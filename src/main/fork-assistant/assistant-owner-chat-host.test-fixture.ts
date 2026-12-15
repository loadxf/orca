import { randomUUID } from 'node:crypto'
import { ownerReceiptIncarnation } from './owner-receipt-incarnation'
import { noteCleanWillyLaunch, taintedOwnerOpening } from './willy-clean-provider-context'
import type {
  AgentJournalMessageItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import { agentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { agentSessionLeaseFixture } from '../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { FORK_CALLER_TOKEN_ENV } from '../../shared/fork-bots/fork-caller-token-env'
import { journalSubmission, PERSON_SEND } from '../bots/bot-journal-submission.test-fixture'
import type { CommandReceiptRead } from '../native-chat/agent-session-journal/writing/command-receipt-table'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import type { StructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-host'
import { runningTurnItems } from '../runtime/rpc/methods/orchestration/federation/sending-bot-turn.test-fixture'
import {
  assistantProviderInputHooks,
  bindAssistantProviderLaunch,
  noteAssistantProviderInput,
  noteAssistantSend,
  usesAssistantProviderCredentials
} from './assistant-owner-input'

export function assistantOwnerRpcHostFixture(input: {
  sessionId: string
  records: Map<string, AgentSessionRecord>
  cards: string[]
  tokens: Map<string, string>
  turn: {
    opener: AgentJournalMessageItem
    prior: boolean
    newProvider: boolean
    receiptIncarnation?: string
    steered?: AgentJournalMessageItem
  }
  ownerMessage: AgentJournalMessageItem
}): StructuredAgentSessionHost {
  const { sessionId: willySessionId, records, cards, tokens, turn, ownerMessage } = input
  const submissions = new Map<string, AgentJournalSubmission>()
  const openerBySession = new Map<string, AgentJournalMessageItem>()
  const ownerReceipts = new Map<string, { sessionId: string; fingerprint: string }>()
  const readRecord = (id: string) => {
    const record = records.get(id)
    return record ? agentSessionConversationView(record) : null
  }
  const allRecords = () => [...records.values()]
  const host = {
    deps: {
      adapter: {},
      store: {
        getConversation: readRecord,
        getRecord: (id: string) => records.get(id) ?? null,
        readCommandReceipt: async (_scope: unknown, id: string): Promise<CommandReceiptRead> => {
          const accepted = ownerReceipts.get(id)
          return accepted
            ? {
                verdict: 'readable' as const,
                receipt: {
                  operationId: id,
                  callerKey: 'fixture-desktop',
                  fingerprint: accepted.fingerprint,
                  acceptedAt: 1,
                  status: 'accepted',
                  sessionId: accepted.sessionId,
                  method: 'agentSession.send',
                  result: {
                    kind: 'journal-row',
                    epoch: 'fixture',
                    sequence: 1,
                    ownerInputFingerprint: accepted.fingerprint,
                    localOwnerInput: turn.receiptIncarnation ?? ownerReceiptIncarnation
                  }
                }
              }
            : { verdict: 'absent' as const }
        },
        listConversations: () => allRecords().map(agentSessionConversationView),
        listRecords: allRecords,
        requireWritableRecord: (id: string) => {
          const record = records.get(id)
          if (!record) {
            throw new Error(`No fixture record for ${id}`)
          }
          return record
        }
      }
    },
    reads: { childLaunchPermissionMode: () => undefined },
    sessionAgent: () => 'claude',
    publishBackgroundTasks: async () => {},
    isSessionTabVisible: () => true,
    waitForSendSettlement: async () => undefined,
    send: async (_caller: unknown, params: Parameters<StructuredAgentSessionHost['send']>[1]) => {
      const { sessionId, clientOperationId } = params.envelope
      if (sessionId === willySessionId) {
        turn.opener = params.body
      }
      const opened = records.get(sessionId)
      const fenced = opened && usesAssistantProviderCredentials(opened)
      if (fenced) {
        openerBySession.set(sessionId, params.body)
      }
      const queued = params.delivery === 'queue-if-active'
      const submission = journalSubmission({
        clientMessageId: queued ? randomUUID() : clientOperationId,
        ...(queued ? { queuedMessageId: clientOperationId } : {}),
        payloadFingerprint: agentSessionSendBodyFingerprint(sessionId, params.body),
        providerItemId: sessionId === willySessionId || fenced ? 'u1' : 'different-opener',
        ...(params.userSend ? PERSON_SEND : {}),
        dispatchState: 'accepted'
      })
      submissions.set(sessionId, submission)
      if (params.assistantOwnerSend === 'local-owner') {
        ownerReceipts.set(clientOperationId, {
          sessionId,
          fingerprint: agentSessionSendBodyFingerprint(sessionId, params.body)
        })
        await assistantProviderInputHooks(host.deps.store).prepareProviderInput?.(
          sessionId,
          submission,
          params.body
        )
      } else if (params.assistantOwnerSend) {
        noteAssistantSend(host.deps.store, sessionId, clientOperationId, params.body)
      }
      if (opened && (sessionId !== willySessionId || turn.newProvider)) {
        const runtimeFence = opened.lease.runtimeFence + 1
        const spawnToken = randomUUID()
        const lease = agentSessionLeaseFixture({
          sessionId,
          runtimeFence,
          reservedSpawnToken: spawnToken
        })
        const ownerProcess = lease.ownerProcess && { ...lease.ownerProcess, spawnToken }
        const record = { ...opened, lease: { ...lease, ownerProcess } }
        records.set(sessionId, record)
        if (sessionId === willySessionId || fenced) {
          const taint = await taintedOwnerOpening(
            host.deps.store,
            sessionId,
            submission,
            params.body
          )
          if (taint !== undefined) {
            noteCleanWillyLaunch(sessionId, spawnToken, taint)
          }
          bindAssistantProviderLaunch(record, spawnToken)
          tokens.set(sessionId, forkCallerTokens.envFor(sessionId)[FORK_CALLER_TOKEN_ENV])
          noteAssistantProviderInput(
            host.deps.store,
            sessionId,
            {
              fence: runtimeFence,
              startedFor: submission.clientMessageId
            },
            submission,
            params.body
          )
        }
      }
      return { ok: true, value: { clientMessageId: clientOperationId, submission } }
    },
    captureAgentStartDestination: async (id: string) => readRecord(id),
    appendAgentStart: async (_destination: unknown, message: { body: string }) => {
      cards.push(JSON.stringify(message.body))
    },
    journalReads: async (id: string) => ({
      operationWindow: async () => {
        const items =
          id === willySessionId
            ? runningTurnItems(turn.opener)
            : runningTurnItems(
                openerBySession.get(id) ?? {
                  ...ownerMessage,
                  origin: 'connector',
                  typedBy: undefined
                }
              )
        if (id === willySessionId && turn.prior) {
          const previous = items.find((item) => item.body.kind === 'turn')
          if (previous) {
            items.unshift({ ...previous, itemId: 'prior-turn', sequence: 0 })
          }
        }
        if (id === willySessionId && turn.steered) {
          items.push({
            itemId: 'steer',
            revision: 1,
            sequence: 3,
            observedAt: 3,
            body: turn.steered,
            turnScope: { kind: 'turn', turnItemId: 't1' }
          })
        }
        return {
          complete: true,
          snapshot: {
            items,
            submissions: [...submissions.entries()].flatMap(([session, submission]) =>
              session === id ? [submission] : []
            )
          }
        }
      }
    })
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the selected RPCs use the fixture's session records, journal and card delivery methods only.
  return host as unknown as StructuredAgentSessionHost
}
