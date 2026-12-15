// Plan 5.2 (A19): the window reads the assistant's asks and answers them. Only the window's main
// frame may, so script in the page (an add-on) can neither read nor answer them.
import type { IpcMainInvokeEvent } from 'electron'
import {
  askMatchesScope,
  type AssistantAsk,
  type AssistantAskAnswer
} from '../../../shared/fork-assistant/assistant-asks'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import { claimAsk, readAsks, waitingAsks } from '../../fork-assistant/assistant-ask-store'
import { noteAskInChat } from '../../fork-assistant/assistant-ask-announce'
import { notifyForkBotsChanged } from '../../fork-bots/fork-bots-changed'
import { runApprovedAsk } from '../../fork-assistant/assistant-ask-run'
import { ownerCall } from '../../fork-assistant/assistant-owner-call'
import { readActivity, undoActivity } from '../../fork-assistant/assistant-activity'
import { readAlwaysAllow, writeAlwaysAllow } from '../../fork-assistant/assistant-always-allow'
import { readAssistantLimits, writeAssistantLimits } from '../../fork-assistant/assistant-limits'
import { reviewNow } from '../../fork-assistant/assistant-review'
import { readRoutines, writeRoutines } from '../../fork-assistant/assistant-routines'
import { followUpsOn, setFollowUps } from '../../fork-assistant/assistant-follow-ups'
import { learnThis } from '../../fork-assistant/assistant-learn-this'
import {
  readToolFreeAgent,
  writeToolFreeAgent
} from '../../fork-assistant/assistant-tool-free-agent'
import {
  checkAssistantProvider,
  lastProviderCheck
} from '../../fork-assistant/assistant-provider-check'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import {
  OUTSIDE_DRAFT_RECOVERY,
  OUTSIDE_REPLY_ALREADY_SENT,
  outsideMailDraftRefusal
} from '../../fork-assistant/assistant-draft-mail'
import { connectorDraftProcess } from '../../fork-assistant/assistant-draft-connector'
import { assistantBotId } from '../../fork-assistant/assistant-mark'
import { OUTSIDE_REPLY } from '../../fork-assistant/assistant-outside-turns'
import { forkBotOfSession } from '../../fork-bots/fork-session-bot'
import { isTrustedUIRenderer } from '../ui'
import { readAgentSessionRecordStore } from '../../runtime/orchestration/addressing/session-lineage/structured-session-lineage'

type Answer = AssistantAskAnswer

const fromMainFrame = (event: IpcMainInvokeEvent) => event.senderFrame === event.sender.mainFrame
const fromOwnerWindow = (event: IpcMainInvokeEvent) =>
  fromMainFrame(event) && isTrustedUIRenderer(event.sender)

function askId(args: unknown): string | null {
  return typeof args === 'object' && args !== null && 'id' in args && typeof args.id === 'string'
    ? args.id
    : null
}

function askScope(runtime: OrcaRuntimeService, raw: unknown) {
  if (!raw || typeof raw !== 'object' || !('hostId' in raw) || raw.hostId !== 'local') {
    return null
  }
  if ('sessionId' in raw === 'botId' in raw) {
    return null
  }
  const id = 'sessionId' in raw ? raw.sessionId : 'botId' in raw ? raw.botId : null
  if (typeof id !== 'string' || id.length === 0 || id.length > 256) {
    return null
  }
  const sessionId = 'sessionId' in raw ? id : undefined
  if (
    sessionId &&
    readAgentSessionRecordStore()?.getRecord(sessionId)?.location.executionHostId !== 'local'
  ) {
    return null
  }
  const botId = sessionId ? forkBotOfSession(sessionId)?.botId : id
  const bot = runtime.bots.list().find((candidate) => candidate.id === botId)
  if (!bot) {
    return null
  }
  return (ask: AssistantAsk) =>
    askMatchesScope(ask, { botId: bot.id, sessionId }, bot.chatSessionId ?? null, assistantBotId())
}

function unboundDraft(ask: AssistantAsk): boolean {
  if (ask.method !== OUTSIDE_REPLY) {
    return false
  }
  const { params } = ask
  return (
    !ask.origin?.sessionId ||
    !ask.draftTurn ||
    !params ||
    typeof params !== 'object' ||
    !('kind' in params) ||
    (params.kind === 'connector'
      ? !('processId' in params) || params.processId !== connectorDraftProcess
      : params.kind !== 'mail' || !('mailbox' in params) || typeof params.mailbox !== 'string')
  )
}

function draftMailRefusal(runtime: OrcaRuntimeService, ask: AssistantAsk): string | null {
  const { params } = ask
  if (
    ask.method !== OUTSIDE_REPLY ||
    !ask.draftTurn ||
    !ask.origin ||
    !params ||
    typeof params !== 'object' ||
    !('kind' in params) ||
    params.kind !== 'mail' ||
    !('mailbox' in params) ||
    typeof params.mailbox !== 'string'
  ) {
    return null
  }
  const id = ask.draftTurn.destinationKey
  const db = runtime.getOrchestrationDb()
  const original = db.getMessageById(id)
  return outsideMailDraftRefusal(db, original, {
    id,
    botId: ask.origin.botId,
    sessionId: ask.origin.sessionId ?? undefined,
    mailbox: params.mailbox,
    ...('peerConversationId' in params && typeof params.peerConversationId === 'string'
      ? { peerConversationId: params.peerConversationId }
      : {})
  })
}

export function registerAssistantAskHandlers(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService | undefined
): void {
  ipc.handle('forkBots:listAsks', (event: IpcMainInvokeEvent, scope: unknown): AssistantAsk[] => {
    const matches = runtime && fromOwnerWindow(event) ? askScope(runtime, scope) : null
    return runtime && matches
      ? waitingAsks().flatMap((ask) => {
          if (!matches(ask)) {
            return []
          }
          const refusal = unboundDraft(ask)
            ? OUTSIDE_DRAFT_RECOVERY
            : draftMailRefusal(runtime, ask)
          if (refusal === OUTSIDE_REPLY_ALREADY_SENT) {
            return []
          }
          return [refusal ? { ...ask, approvalUnavailable: refusal } : ask]
        })
      : []
  })
  ipc.handle('forkBots:listActivity', (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) ? readActivity().slice(0, 50) : []
  )
  ipc.handle(
    'forkBots:undoActivity',
    async (event: IpcMainInvokeEvent, args: unknown): Promise<Answer> => {
      const id = askId(args)
      return fromMainFrame(event) && id
        ? undoActivity(id)
        : { ok: false, message: 'Undo in the Orca window.' }
    }
  )
  ipc.handle('forkBots:readAlwaysAllow', (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) ? readAlwaysAllow() : {}
  )
  // The owner's own setting: only the window's main frame writes it, never a command.
  ipc.handle('forkBots:writeAlwaysAllow', (event: IpcMainInvokeEvent, args: unknown): Answer => {
    if (!fromMainFrame(event) || typeof args !== 'object' || args === null) {
      return { ok: false, message: 'Change this in the Orca window.' }
    }
    writeAlwaysAllow(args)
    return { ok: true }
  })
  ipc.handle('forkBots:lastProviderCheck', (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) ? lastProviderCheck() : null
  )
  ipc.handle('forkBots:checkProvider', async (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) && runtime ? checkAssistantProvider(runtime) : null
  )
  ipc.handle('forkBots:readToolFreeAgent', (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) ? readToolFreeAgent() : null
  )
  ipc.handle('forkBots:writeToolFreeAgent', (event: IpcMainInvokeEvent, agent: unknown): Answer => {
    if (!fromMainFrame(event)) {
      return { ok: false, message: 'Change this in the Orca window.' }
    }
    writeToolFreeAgent(agent)
    return { ok: true }
  })
  ipc.handle('forkBots:readLimits', (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) ? readAssistantLimits() : null
  )
  ipc.handle('forkBots:writeLimits', (event: IpcMainInvokeEvent, value: unknown): Answer => {
    if (!fromMainFrame(event)) {
      return { ok: false, message: 'Change this in the Orca window.' }
    }
    writeAssistantLimits(value)
    return { ok: true }
  })
  ipc.handle('forkBots:reviewNow', async (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) && runtime ? reviewNow(runtime) : []
  )
  ipc.handle('forkBots:readRoutines', (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) ? readRoutines() : {}
  )
  ipc.handle('forkBots:writeRoutines', (event: IpcMainInvokeEvent, value: unknown): Answer => {
    if (!fromMainFrame(event)) {
      return { ok: false, message: 'Change this in the Orca window.' }
    }
    writeRoutines(value)
    return { ok: true }
  })
  ipc.handle('forkBots:followUpsOn', (event: IpcMainInvokeEvent) =>
    fromMainFrame(event) ? followUpsOn() : false
  )
  ipc.handle(
    'forkBots:setFollowUps',
    async (event: IpcMainInvokeEvent, on: unknown): Promise<Answer> => {
      if (!fromMainFrame(event) || !runtime) {
        return { ok: false, message: 'Change this in the Orca window.' }
      }
      await setFollowUps(runtime, on === true)
      return { ok: true }
    }
  )
  ipc.handle('forkBots:learnThis', async (event: IpcMainInvokeEvent): Promise<Answer> => {
    if (!fromMainFrame(event) || !runtime) {
      return { ok: false, message: 'Use this in the Orca window.' }
    }
    return learnThis(runtime).then(
      () => ({ ok: true as const }),
      (error: unknown) => ({ ok: false as const, message: String(error) })
    )
  })
  const answer = (
    event: IpcMainInvokeEvent,
    args: unknown,
    choice: 'approve' | 'decline'
  ): Answer | Promise<Answer> => {
    const id = askId(args)
    if (
      !runtime ||
      !fromOwnerWindow(event) ||
      !id ||
      !args ||
      typeof args !== 'object' ||
      !('scope' in args)
    ) {
      return { ok: false, message: 'Answer requests in the Orca window.' }
    }
    const matches = askScope(runtime, args.scope)
    const version = 'version' in args ? args.version : undefined
    if (choice === 'approve' && typeof version !== 'string') {
      return { ok: false, message: 'Review the current request before approving it.' }
    }
    if (
      choice === 'approve' &&
      matches &&
      readAsks().some((row) => row.id === id && matches(row) && unboundDraft(row))
    ) {
      return { ok: false, message: OUTSIDE_DRAFT_RECOVERY }
    }
    const ask =
      matches &&
      claimAsk(
        id,
        choice,
        undefined,
        undefined,
        (row) =>
          matches(row) &&
          ((choice === 'decline' && version === undefined) || version === row.fingerprint)
      )
    if (!ask) {
      return { ok: false, message: 'This request is no longer available here.' }
    }
    notifyForkBotsChanged()
    if (choice === 'decline') {
      noteAskInChat(ask, `Your owner declined ${ask.id}: ${ask.summary}. It was not done.`)
      return { ok: true }
    }
    return runApprovedAsk(ask, ownerCall(runtime))
      .then((line): Answer => {
        noteAskInChat(ask, line)
        const ran = readAsks().find((entry) => entry.id === ask.id)
        return ran?.status === 'failed' ? { ok: false, message: line } : { ok: true }
      })
      .finally(notifyForkBotsChanged)
  }
  ipc.handle('forkBots:declineAsk', (event: IpcMainInvokeEvent, args: unknown) =>
    answer(event, args, 'decline')
  )
  ipc.handle('forkBots:approveAsk', async (event: IpcMainInvokeEvent, args: unknown) =>
    answer(event, args, 'approve')
  )
}
