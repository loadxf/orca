import { randomUUID } from 'node:crypto'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { matchHandoffBotTarget } from '../../shared/fork-bots/chat-nl-commands'
import type { ForkHandoffChatResult } from '../../shared/fork-bots/fork-chat-actions'
import { requireStructuredHost, startBotSession } from '../bots/bot-chat-session'
import { botMessageBody } from '../bots/bot-run-message-body'
import { sendAgentTurn } from '../runtime/orchestration/turn-delivery/send-agent-turn'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { agentSessionRecordShownName } from '../runtime/agent-session/records/agent-session-record-shown-name'
import { readBotChatProject, type ProjectCatalog } from './bot-chat-projects'
import { fileHandoverChat } from './fork-handover'
import { buildFullChatContinuationPrompt } from './fork-switch-model'
import { assertForkOwner } from './fork-owner-only'
import type { ForkCaller } from './fork-caller'

type Deps = { runtime: OrcaRuntimeService; catalog: ProjectCatalog }

const CALLER_KEY = 'fork:handoff-chat'

export type ForkHandoffChatRequest = {
  sessionId: string
  targetBotId?: string
  targetBotName?: string
  note?: string
}

export async function handoffChatToBot(
  { runtime, catalog }: Deps,
  caller: ForkCaller,
  request: ForkHandoffChatRequest
): Promise<ForkHandoffChatResult> {
  assertForkOwner(caller, 'handing off a chat to another bot')
  const bots = runtime.bots.list()
  const targetBot = request.targetBotId
    ? (bots.find((bot) => bot.id === request.targetBotId) ?? null)
    : request.targetBotName
      ? matchHandoffBotTarget(request.targetBotName, bots)
      : null

  if (!targetBot) {
    if (request.targetBotId) {
      throw new Error('bot_not_found: target bot does not exist.')
    }
    return { kind: 'unmatched' }
  }

  const host = await requireStructuredHost(runtime)
  const sourceRecord = host.deps.store.getConversation(request.sessionId)
  if (!sourceRecord) {
    throw new Error('chat_not_found: source chat does not exist.')
  }

  const title = agentSessionRecordShownName(host.deps.store, sourceRecord)
  const filing = readBotChatProject(catalog, sourceRecord.sessionId)
  const extra = [
    `This session was handed off to you (${targetBot.name}). Review the full context above and pick up seamlessly.`,
    request.note?.trim() ? `Owner note: ${request.note.trim()}` : null
  ]
    .filter((part): part is string => Boolean(part))
    .join('\n')
  const prompt = await buildFullChatContinuationPrompt(runtime, sourceRecord.sessionId, extra)

  const newSessionId = randomUUID()
  await startBotSession(runtime, targetBot, { sessionId: newSessionId })
  if (title) {
    await host.setUserConversationName(newSessionId, title, 'rename')
  }
  if (filing) {
    fileHandoverChat(runtime, { botId: targetBot.id, sessionId: newSessionId }, filing.projectId)
  }

  const outcome = await sendAgentTurn({
    kind: 'structured-session',
    host,
    sessionId: newSessionId,
    callerKey: CALLER_KEY,
    turn: {
      body: {
        ...botMessageBody(prompt),
        origin: 'took-over',
        tookOver: { workspace: title || '' }
      },
      operationId: mintAgentSessionOperationId(Date.now()),
      expectedRuntimeFence: host.deps.store.requireWritableRecord(newSessionId).lease.runtimeFence,
      delivery: 'queue'
    }
  })

  if (outcome.kind === 'refused') {
    throw new Error(outcome.refusal.message ?? `Could not hand off chat to ${targetBot.name}.`)
  }
  if (outcome.kind === 'sent' && outcome.submission?.dispatchState === 'rejected') {
    throw new Error(outcome.submission.reason ?? `${targetBot.name} rejected the handoff turn.`)
  }

  return {
    kind: 'handed-off',
    sessionId: newSessionId,
    botId: targetBot.id,
    botName: targetBot.name,
    folderWorkspaceId: targetBot.folderWorkspaceId
  }
}
