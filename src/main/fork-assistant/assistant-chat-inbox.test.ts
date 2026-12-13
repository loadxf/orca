// Plan 13: another bot's request and a message from a device not marked as yours never reach a chat
// of the assistant's with tools.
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
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER,
  type RpcCallerIdentity
} from '../runtime/rpc/callers/rpc-caller-identity'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import '../runtime/orchestration/db/contract-constants'
import '../runtime/orchestration/db/messages/mailbox-routing-page'
import '../runtime/orchestration/db/dispatch-row-writer'
import '../runtime/orchestration/db/attempt-outcome-projection'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import { recordAssistantChatKind } from './assistant-chat-kind'
import { markAssistant } from './assistant-mark'
import {
  YOURS_CHAT_REFUSAL,
  assertMayTypeIntoAssistantChat,
  assistantRequestNeedsOutsideChat,
  withAssistantOutsideChat
} from './assistant-chat-inbox'

let store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))

const withTools = (id: string) => id === 'home' || id === 'yours'
const phone = (deviceId: string): RpcCallerIdentity => ({ kind: 'paired-device', deviceId })

function types(sessionId: string, caller: RpcCallerIdentity, method = 'agentSession.send') {
  return () =>
    assertMayTypeIntoAssistantChat(
      { method, params: { envelope: { sessionId } } },
      { caller },
      withTools
    )
}

describe('a chat of the assistant’s with tools', () => {
  beforeEach(() => applyWindowOwnerRule((deviceId) => deviceId === 'my-phone'))
  afterEach(() => applyWindowOwnerRule(null))

  it('takes words only from the window or a device marked as yours', () => {
    expect(types('home', DESKTOP_RPC_CALLER)).not.toThrow()
    expect(types('yours', phone('my-phone'))).not.toThrow()
    for (const method of [
      'agentSession.send',
      'agentSession.queuedMessageUpdate',
      'agentSession.respondToApproval',
      'agentSession.threadGoal'
    ]) {
      expect(types('home', phone('desk'), method)).toThrow(YOURS_CHAT_REFUSAL)
      expect(types('yours', LOCAL_CLI_RPC_CALLER, method)).toThrow(YOURS_CHAT_REFUSAL)
    }
    expect(types('outside', phone('desk'))).not.toThrow()
  })

  it('lets only you change what it does next: its queue, its turn, a restart’s continue', () => {
    for (const method of ['agentSession.cancel', 'agentSession.queuedMessageDelete']) {
      expect(types('home', LOCAL_CLI_RPC_CALLER, method)).toThrow(YOURS_CHAT_REFUSAL)
      expect(types('outside', LOCAL_CLI_RPC_CALLER, method)).not.toThrow()
    }
    const restart = (params: unknown, caller: RpcCallerIdentity) => () =>
      assertMayTypeIntoAssistantChat(
        { method: 'agentSession.restartContinue', params },
        { caller },
        withTools
      )
    expect(restart({}, phone('desk'))).toThrow(YOURS_CHAT_REFUSAL)
    expect(restart({ sessionIds: ['outside', 'home'] }, phone('desk'))).toThrow(YOURS_CHAT_REFUSAL)
    expect(restart({ sessionIds: ['outside'] }, phone('desk'))).not.toThrow()
    expect(restart({}, DESKTOP_RPC_CALLER)).not.toThrow()
  })

  it('sends another bot’s request to an outside chat unless it names one', () => {
    const bot = { id: 'assistant' }
    expect(
      assistantRequestNeedsOutsideChat({ bot, via: 'alias', chat: null }, 'assistant', withTools)
    ).toBe(true)
    expect(
      assistantRequestNeedsOutsideChat(
        { bot, via: 'address', chat: 'yours' },
        'assistant',
        withTools
      )
    ).toBe(true)
    expect(
      assistantRequestNeedsOutsideChat(
        { bot, via: 'address', chat: 'outside' },
        'assistant',
        withTools
      )
    ).toBe(false)
    expect(
      assistantRequestNeedsOutsideChat(
        { bot: { id: 'builder' }, via: 'alias', chat: null },
        'assistant',
        withTools
      )
    ).toBe(false)
  })
})

describe('assistant worker chats under default session lookup', () => {
  const HOME_CHAT = testOrcaSessionId('inbox-assistant-home')
  const YOURS_CHAT = testOrcaSessionId('inbox-assistant-yours')
  const OUTSIDE_CHAT = testOrcaSessionId('inbox-assistant-outside')
  const WORKER_CHAT = testOrcaSessionId('inbox-assistant-worker')
  const BUILDER_CHAT = testOrcaSessionId('inbox-builder-home')
  const opened: { db: OrchestrationDb; dir: string }[] = []

  beforeEach(() => {
    applyWindowOwnerRule((deviceId) => deviceId === 'my-phone')
    store = ForkStore.inMemory()
    markAssistant(store, 'willy')
    recordAssistantChatKind(YOURS_CHAT, 'willy', 'yours')
    recordAssistantChatKind(OUTSIDE_CHAT, 'willy', 'outside')

    const dir = mkdtempSync(join(tmpdir(), 'orca-assistant-chat-inbox-'))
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
  })

  afterEach(() => {
    applyWindowOwnerRule(null)
    for (const { db, dir } of opened.splice(0)) {
      db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses non-owner typing and approval RPCs into assistant worker chats', () => {
    const callDefault = (sessionId: string, caller: RpcCallerIdentity, method: string) => () =>
      assertMayTypeIntoAssistantChat({ method, params: { envelope: { sessionId } } }, { caller })

    for (const method of [
      'agentSession.send',
      'agentSession.respondToApproval',
      'agentSession.setOption'
    ]) {
      expect(callDefault(WORKER_CHAT, LOCAL_CLI_RPC_CALLER, method)).toThrow(YOURS_CHAT_REFUSAL)
      expect(callDefault(WORKER_CHAT, phone('desk'), method)).toThrow(YOURS_CHAT_REFUSAL)
      expect(callDefault(WORKER_CHAT, DESKTOP_RPC_CALLER, method)).not.toThrow()
      expect(callDefault(WORKER_CHAT, phone('my-phone'), method)).not.toThrow()
    }

    // Outside chats and other bots remain reachable by non-owner callers.
    expect(callDefault(OUTSIDE_CHAT, LOCAL_CLI_RPC_CALLER, 'agentSession.send')).not.toThrow()
    expect(callDefault(BUILDER_CHAT, phone('desk'), 'agentSession.send')).not.toThrow()
  })

  it('routes bot requests addressed to an assistant worker chat into an outside chat instead', () => {
    const bot = { id: 'willy' }
    expect(
      assistantRequestNeedsOutsideChat({ bot, via: 'address', chat: WORKER_CHAT }, 'willy')
    ).toBe(true)
    expect(withAssistantOutsideChat({ bot, via: 'address', chat: WORKER_CHAT })).toEqual({
      bot,
      via: 'address',
      chat: WORKER_CHAT,
      newChat: true
    })

    // Existing outside chats and non-assistant bots stay untouched.
    expect(
      assistantRequestNeedsOutsideChat({ bot, via: 'address', chat: OUTSIDE_CHAT }, 'willy')
    ).toBe(false)
    expect(withAssistantOutsideChat({ bot, via: 'address', chat: OUTSIDE_CHAT })).toEqual({
      bot,
      via: 'address',
      chat: OUTSIDE_CHAT
    })
    expect(
      assistantRequestNeedsOutsideChat(
        { bot: { id: 'builder' }, via: 'address', chat: BUILDER_CHAT },
        'willy'
      )
    ).toBe(false)
  })
})
