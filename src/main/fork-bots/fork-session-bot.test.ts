import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { agentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import type { OrcaSessionId } from '../../shared/agent-session/identity/orca-session-address'
import { testOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address-test-fixture'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import '../runtime/orchestration/db/contract-constants'
import '../runtime/orchestration/db/messages/mailbox-routing-page'
import '../runtime/orchestration/db/dispatch-row-writer'
import '../runtime/orchestration/db/attempt-outcome-projection'
import type { AgentSessionRecordReader } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { createForkSessionBotResolver } from './fork-session-bot'

const opened: { db: OrchestrationDb; dir: string }[] = []

afterEach(() => {
  for (const { db, dir } of opened.splice(0)) {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

function openDb(): OrchestrationDb {
  const dir = mkdtempSync(join(tmpdir(), 'orca-fork-session-bot-'))
  const db = new OrchestrationDb(join(dir, 'orchestration.db'))
  opened.push({ db, dir })
  return db
}

function recordDispatch(
  db: OrchestrationDb,
  creatorSessionId: OrcaSessionId,
  assigneeSessionId: OrcaSessionId
): void {
  const task = db.createTask({
    runId: 'run_legacy_local',
    spec: `${creatorSessionId}->${assigneeSessionId}`
  })
  const dispatch = db.createDispatchContext({
    taskId: task.id,
    assigneeHandle: `term_${assigneeSessionId}`,
    creator: { kind: 'session', orcaSessionId: creatorSessionId },
    maxDepth: Number.MAX_SAFE_INTEGER
  })
  db.db
    .prepare('UPDATE dispatch_contexts SET assignee_orca_session_id = ? WHERE id = ?')
    .run(assigneeSessionId, dispatch.id)
}

function makeRecords(workspaces: Record<string, string>): AgentSessionRecordReader {
  const entries = new Map(
    Object.entries(workspaces).map(([sessionId, workspaceId]) => {
      const base = agentSessionRecordFixture(
        agentSessionLeaseFixture({ sessionId, runtimeKind: 'native' })
      )
      return [
        sessionId,
        agentSessionConversationView({ ...base, location: { ...base.location, workspaceId } })
      ] as const
    })
  )
  return {
    getRecord: (id) => entries.get(id) ?? null,
    listRecords: () => [...entries.values()]
  }
}

describe('createForkSessionBotResolver', () => {
  it('attributes sub-workers dispatched by a model-switched or rewound bot worker to the originating bot', () => {
    const db = openDb()
    const botChat = testOrcaSessionId('bot-chat')
    const w1 = testOrcaSessionId('worker-1')
    const w1New = testOrcaSessionId('worker-1-switched')
    const w2 = testOrcaSessionId('worker-2')
    const w2New = testOrcaSessionId('worker-2-rewound')
    const w3 = testOrcaSessionId('worker-3')

    recordDispatch(db, botChat, w1)
    recordDispatch(db, w1New, w2)
    recordDispatch(db, w2New, w3)

    const continuations: Record<string, string> = {
      [w1New]: w1,
      [w2New]: w2
    }
    const resolve = createForkSessionBotResolver({
      bots: () => [{ id: 'bot-b', name: 'Bot B', folderWorkspaceId: 'bot-home' }],
      db: () => db,
      records: () =>
        makeRecords({
          [botChat]: 'folder:bot-home',
          [w1]: 'folder:proj-ws',
          [w1New]: 'folder:proj-ws',
          [w2]: 'folder:proj-ws',
          [w2New]: 'folder:proj-ws',
          [w3]: 'folder:proj-ws'
        }),
      continuedFrom: (id) => continuations[id] ?? null
    })

    expect(resolve(botChat)).toEqual({ botId: 'bot-b', agent: false })
    expect(resolve(w1)).toEqual({ botId: 'bot-b', agent: true })
    expect(resolve(w1New)).toEqual({ botId: 'bot-b', agent: true })
    expect(resolve(w2)).toEqual({ botId: 'bot-b', agent: true })
    expect(resolve(w3)).toEqual({ botId: 'bot-b', agent: true })
  })

  it('preserves fail-closed chain limits, self-dispatch guards, home precedence, and deleted-bot eviction', () => {
    const db = openDb()
    const botBChat = testOrcaSessionId('bot-b-chat')
    const botBHomeWorker = testOrcaSessionId('bot-b-home-worker')
    const botCChat = testOrcaSessionId('bot-c-chat')
    const selfA = testOrcaSessionId('self-session-a')
    const selfB = testOrcaSessionId('self-session-b')
    const cycleA = testOrcaSessionId('cycle-session-a')
    const cycleB = testOrcaSessionId('cycle-session-b')
    const childOfCycle = testOrcaSessionId('child-of-cycle')

    recordDispatch(db, botBChat, botBHomeWorker)
    recordDispatch(db, botBChat, botCChat)
    recordDispatch(db, selfB, selfA)
    recordDispatch(db, cycleB, childOfCycle)

    let bots = [
      { id: 'bot-b', name: 'Bot B', folderWorkspaceId: 'bot-b-home' },
      { id: 'bot-c', name: 'Bot C', folderWorkspaceId: 'bot-c-home' }
    ]
    const continuations: Record<string, string> = {
      [selfB]: selfA,
      [cycleA]: cycleB,
      [cycleB]: cycleA
    }
    const resolve = createForkSessionBotResolver({
      bots: () => bots,
      db: () => db,
      records: () =>
        makeRecords({
          [botBChat]: 'folder:bot-b-home',
          [botBHomeWorker]: 'folder:bot-b-home',
          [botCChat]: 'folder:bot-c-home',
          [selfA]: 'folder:proj-ws',
          [selfB]: 'folder:proj-ws',
          [cycleA]: 'folder:proj-ws',
          [cycleB]: 'folder:proj-ws',
          [childOfCycle]: 'folder:proj-ws'
        }),
      continuedFrom: (id) => continuations[id] ?? null
    })

    // Worker in own bot's home is its agent; work handed to another bot's home stays that bot's own.
    expect(resolve(botBHomeWorker)).toEqual({ botId: 'bot-b', agent: true })
    expect(resolve(botCChat)).toEqual({ botId: 'bot-c', agent: false })
    // Self-dispatch across a continuation chain returns null rather than looping.
    expect(resolve(selfA)).toBeNull()
    expect(resolve(selfB)).toBeNull()
    // Cyclic continuation chain on an ancestor creator fails closed.
    expect(() => resolve(childOfCycle)).toThrow('fork_chat_chain_unreadable')
    // Deleting the bot evicts the cached agent mapping.
    bots = [{ id: 'bot-c', name: 'Bot C', folderWorkspaceId: 'bot-c-home' }]
    expect(resolve(botBHomeWorker)).toBeNull()
  })
})
