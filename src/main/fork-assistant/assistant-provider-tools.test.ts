import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  agentSessionConversationView,
  type AgentSessionConversationView
} from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { testOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address-test-fixture'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import '../runtime/orchestration/db/contract-constants'
import '../runtime/orchestration/db/messages/mailbox-routing-page'
import '../runtime/orchestration/db/dispatch-row-writer'
import '../runtime/orchestration/db/attempt-outcome-projection'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import { markAssistant } from './assistant-mark'
import { recordAssistantChatKind } from './assistant-chat-kind'
import {
  CLAUDE_CHROME_TOOLS,
  readCodexConfigServers,
  withAssistantClaudeServersOnly,
  withAssistantCodexAppsOff
} from './assistant-provider-tools'

let store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

const HOME_CHAT = testOrcaSessionId('assistant-home-chat')
const YOURS_CHAT = testOrcaSessionId('assistant-yours-chat')
const OUTSIDE_CHAT = testOrcaSessionId('assistant-outside-chat')
const WORKER_CHAT = testOrcaSessionId('assistant-worker-chat')
const BUILDER_CHAT = testOrcaSessionId('builder-home-chat')

const opened: { db: OrchestrationDb; dir: string }[] = []

afterEach(() => {
  for (const { db, dir } of opened.splice(0)) {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

beforeEach(async () => {
  store = ForkStore.inMemory()
  markAssistant(store, 'willy')
  recordAssistantChatKind(YOURS_CHAT, 'willy', 'yours')
  recordAssistantChatKind(OUTSIDE_CHAT, 'willy', 'outside')

  const dir = mkdtempSync(join(tmpdir(), 'orca-assistant-provider-tools-'))
  const db = new OrchestrationDb(join(dir, 'orchestration.db'))
  opened.push({ db, dir })

  const task = db.createTask({ runId: 'run_legacy_local', spec: 'assistant worker' })
  const dispatch = db.createDispatchContext({
    taskId: task.id,
    assigneeHandle: 'term_worker',
    creator: { kind: 'session', orcaSessionId: HOME_CHAT },
    maxDepth: Number.MAX_SAFE_INTEGER
  })
  db.db
    .prepare('UPDATE dispatch_contexts SET assignee_orca_session_id = ? WHERE id = ?')
    .run(WORKER_CHAT, dispatch.id)

  const recordOf = (sessionId: string, workspaceId: string) => {
    const base = agentSessionRecordFixture(
      agentSessionLeaseFixture({ sessionId, runtimeKind: 'native' })
    )
    return agentSessionConversationView({
      ...base,
      location: { ...base.location, workspaceId }
    })
  }
  const records = new Map<string, AgentSessionConversationView>([
    [HOME_CHAT, recordOf(HOME_CHAT, 'folder:willy-home')],
    [YOURS_CHAT, recordOf(YOURS_CHAT, 'folder:willy-home')],
    [OUTSIDE_CHAT, recordOf(OUTSIDE_CHAT, 'folder:willy-home')],
    [WORKER_CHAT, recordOf(WORKER_CHAT, 'folder:willy-home')],
    [BUILDER_CHAT, recordOf(BUILDER_CHAT, 'folder:builder-home')]
  ])
  installForkSessionBots({
    bots: () => [
      { id: 'willy', name: 'Willy', folderWorkspaceId: 'willy-home', chatSessionId: HOME_CHAT },
      {
        id: 'builder',
        name: 'Builder',
        folderWorkspaceId: 'builder-home',
        chatSessionId: BUILDER_CHAT
      }
    ],
    db: () => db,
    records: () => ({
      getRecord: (id) => records.get(id) ?? null,
      listRecords: () => [...records.values()]
    })
  })
  await readCodexConfigServers(async () => '[mcp_servers.personal_mail]\ncommand = "mail"\n')
})

describe('assistant provider tool isolation', () => {
  it('isolates Claude servers and Chrome tools for assistant worker chats as well as own chats', () => {
    type ClaudeServerOptions = Parameters<typeof withAssistantClaudeServersOnly>[1]
    const workerInput: ClaudeServerOptions = {
      disallowedTools: ['WebSearch']
    }
    const workerOpts = withAssistantClaudeServersOnly(WORKER_CHAT, workerInput)
    expect(workerOpts.strictMcpConfig).toBe(true)
    expect(workerOpts.disallowedTools).toEqual(['WebSearch', CLAUDE_CHROME_TOOLS])

    const yoursInput: ClaudeServerOptions = {}
    const yoursOpts = withAssistantClaudeServersOnly(YOURS_CHAT, yoursInput)
    expect(yoursOpts.strictMcpConfig).toBe(true)
    expect(yoursOpts.disallowedTools).toEqual([CLAUDE_CHROME_TOOLS])

    // Outside chats (already tool-free) and non-assistant bots stay untouched.
    expect(withAssistantClaudeServersOnly<ClaudeServerOptions>(OUTSIDE_CHAT, {})).toEqual({})
    expect(withAssistantClaudeServersOnly<ClaudeServerOptions>(BUILDER_CHAT, {})).toEqual({})
  })

  it('disables Codex apps, plugins, and owner MCP servers for assistant worker chats', () => {
    const workerConfig = withAssistantCodexAppsOff(
      WORKER_CHAT,
      { 'mcp_servers.orca_relay.enabled': true, 'features.apps': true },
      undefined,
      () => ['personal_mail']
    )
    expect(workerConfig).toEqual({
      'mcp_servers.personal_mail.enabled': false,
      'mcp_servers.orca_relay.enabled': true,
      'features.apps': false,
      'features.plugins': false
    })

    expect(withAssistantCodexAppsOff(YOURS_CHAT, null, undefined, () => ['personal_mail'])).toEqual(
      {
        'mcp_servers.personal_mail.enabled': false,
        'features.apps': false,
        'features.plugins': false
      }
    )

    // Outside chats and non-assistant bots stay untouched.
    expect(
      withAssistantCodexAppsOff(OUTSIDE_CHAT, null, undefined, () => ['personal_mail'])
    ).toBeNull()
    expect(
      withAssistantCodexAppsOff(BUILDER_CHAT, null, undefined, () => ['personal_mail'])
    ).toBeNull()
  })
})
