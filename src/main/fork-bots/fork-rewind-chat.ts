// Edit and Retry where the chat's agent cannot go back in place (an ACP agent, Pi): the chat goes on
// in a new record of the same agent and model, from just before the person's message, as a model
// switch does (fork-continue-with-model). The conversation before it rides the next turn as context,
// and the chat view shows the old record's rows up to that message. Retry sends the message again.
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type {
  AgentJournalMessageItem,
  AgentJournalRenderItem
} from '../../shared/agent-session/journal/agent-session-journal-types'
import type { ForkRewindChatResult } from '../../shared/fork-bots/fork-chat-earlier'
import { isBotAgent } from '../../shared/bot-types'
import { sendAgentTurn } from '../runtime/orchestration/turn-delivery/send-agent-turn'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { agentSessionRecordShownName } from '../runtime/agent-session/records/agent-session-record-shown-name'
import type { ProjectCatalog } from './bot-chat-projects'
import {
  continueChatWithModel,
  FORK_CHAT_NOT_SWITCHABLE,
  readSwitchableChat
} from './fork-continue-with-model'
import { chatContextPrompt, readRecordItems } from './fork-chat-earlier'
import { CHAT_SEED_CLOSING } from '../../shared/fork-bots/fork-chat-seed'
import { assertForkOwner } from './fork-owner-only'
import type { ForkCaller } from './fork-caller'

const CALLER_KEY = 'fork:rewind-chat'

type Request = { sessionId: string; itemId: string; resend?: boolean }

function refuse(why: string): never {
  throw new Error(`${FORK_CHAT_NOT_SWITCHABLE}: ${why}`)
}

/** The person's own message: no command, and not Orca's or another agent's turn. */
function isPersonsMessage(item: AgentJournalRenderItem): boolean {
  const { body } = item
  return (
    body.kind === 'message' &&
    body.role === 'user' &&
    body.origin === undefined &&
    body.from === undefined &&
    body.command === undefined
  )
}

export async function rewindChatInNewRecord(
  deps: { runtime: OrcaRuntimeService; catalog: ProjectCatalog },
  caller: ForkCaller,
  request: Request
): Promise<ForkRewindChatResult> {
  assertForkOwner(caller, 'going back to an earlier message')
  const { host, record } = await readSwitchableChat(deps.runtime, request.sessionId)
  const agent = record.provider
  if (!isBotAgent(agent)) {
    refuse('this agent cannot start the chat again.')
  }
  const { items } = await readRecordItems(host, record.sessionId)
  const named = items.findIndex((item) => item.itemId === request.itemId)
  // Retry names the reply; the person's message before it is the one sent again.
  let at = named
  while (request.resend && at > 0 && !isPersonsMessage(items[at])) {
    at -= 1
  }
  const message = at === -1 ? undefined : items[at]
  if (message?.body.kind !== 'message' || !isPersonsMessage(message)) {
    refuse('there is no message of yours to go back to here.')
  }
  const { blocks } = message.body
  const { model, ...options } = record.options ?? {}
  const continued = await continueChatWithModel(deps, caller, {
    sessionId: record.sessionId,
    agent,
    ...(model || Object.keys(options).length
      ? {
          launch: {
            ...(model ? { model } : {}),
            ...(Object.keys(options).length ? { options } : {})
          }
        }
      : {}),
    // The chat's earlier records too, so a step back after a model switch keeps what came before.
    prompt: await chatContextPrompt(host, record, {
      title: agentSessionRecordShownName(host.deps.store, record) ?? null,
      cut: message.itemId,
      closing: CHAT_SEED_CLOSING
    }),
    cut: message.itemId,
    // Messages queued after the message went with the chat that sent it.
    carryQueued: false
  })
  // The chat has already moved: a send that fails leaves the message in the new chat's composer.
  const resent = request.resend === true && (await sendAgain(host, continued.sessionId, blocks))
  return { ...continued, blocks: caller.kind === 'bot' ? [] : blocks, resent }
}

async function sendAgain(
  host: Awaited<ReturnType<typeof readSwitchableChat>>['host'],
  sessionId: string,
  blocks: AgentJournalMessageItem['blocks']
): Promise<boolean> {
  try {
    const outcome = await sendAgentTurn({
      kind: 'structured-session',
      host,
      sessionId,
      callerKey: CALLER_KEY,
      turn: {
        body: { kind: 'message', role: 'user', blocks },
        operationId: mintAgentSessionOperationId(Date.now()),
        expectedRuntimeFence: host.deps.store.requireWritableRecord(sessionId).lease.runtimeFence,
        delivery: 'queue'
      }
    })
    return (
      outcome.kind !== 'refused' &&
      !(outcome.kind === 'sent' && outcome.submission?.dispatchState === 'rejected')
    )
  } catch (error) {
    console.warn('[fork-bots] a retried message could not be sent again', error)
    return false
  }
}
