// Plan 5.2 (A19): the window reads the assistant's asks and answers them. Only the window's main
// frame may, so script in the page (an add-on) can neither read nor answer them.
import type { IpcMainInvokeEvent } from 'electron'
import {
  askMatchesScope,
  type AssistantAsk,
  type AssistantAskAnswer
} from '../../../shared/fork-assistant/assistant-asks'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import { claimAsk, markAskChecked, readAsks } from '../../fork-assistant/assistant-ask-store'
import { getActiveForkStore } from '../../fork-store/fork-store'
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
import { assistantBotId } from '../../fork-assistant/assistant-mark'
import { isTrustedUIRenderer } from '../ui'
import { registerBotSoulEditor } from './bot-soul-editor'
import { registerWillyDelegationSettings } from './willy-delegation-settings'
import {
  applyApprovedSoul,
  matchesSoulReview,
  recordSoulDecline,
  SOUL_PROPOSAL_METHOD
} from '../../fork-assistant/assistant-soul-approval'
import { DELEGATION_CONTROL_PROPOSAL } from '../../../shared/fork-assistant/delegation-control-approval'
import {
  applyApprovedDelegationControl,
  matchesDelegationControlReview,
  recordDelegationControlDecline
} from '../../fork-assistant/assistant-delegation-approval'
import { OUTSIDE_DRAFT_RECOVERY } from '../../fork-assistant/assistant-draft-mail'
import { assistantAskReviews, unboundOutsideDraft } from '../../fork-assistant/assistant-ask-review'
import { forkBotOfSession } from '../../fork-bots/fork-session-bot'
import { readAgentSessionRecordStore } from '../../runtime/orchestration/addressing/session-lineage/structured-session-lineage'

type Answer = AssistantAskAnswer

const fromMainFrame = (event: IpcMainInvokeEvent) => event.senderFrame === event.sender.mainFrame
const EXACT_REVIEWS = {
  [SOUL_PROPOSAL_METHOD]: matchesSoulReview,
  [DELEGATION_CONTROL_PROPOSAL]: matchesDelegationControlReview
}

function exactReview(method: string) {
  return method === SOUL_PROPOSAL_METHOD || method === DELEGATION_CONTROL_PROPOSAL
    ? EXACT_REVIEWS[method]
    : undefined
}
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

export function registerAssistantAskHandlers(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService | undefined
): void {
  registerBotSoulEditor(ipc, runtime)
  registerWillyDelegationSettings(ipc, runtime)
  ipc.handle(
    'forkBots:listAsks',
    async (event: IpcMainInvokeEvent, scope: unknown): Promise<AssistantAsk[]> => {
      const matches = runtime && fromOwnerWindow(event) ? askScope(runtime, scope) : null
      return runtime && matches
        ? assistantAskReviews(runtime, (ask) => {
            const exact = exactReview(ask.method)
            return matches(ask) && (!exact || exact(ask, ask.fingerprint))
          })
        : []
    }
  )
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
    choice: 'approve' | 'decline' | 'check'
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
    const matchesVersion = (row: AssistantAsk) => {
      const exact = exactReview(row.method)
      return version === row.fingerprint && (!exact || exact(row, version))
    }
    if (choice === 'check') {
      const store = getActiveForkStore()
      if (
        !matches ||
        typeof version !== 'string' ||
        !markAskChecked(id, version, (row) => matches(row) && matchesVersion(row), store)
      ) {
        return { ok: false, message: 'This interrupted request is no longer available here.' }
      }
      return store.flush().then(
        (): Answer => ({ ok: true }),
        (): Answer => ({
          ok: false,
          outcomeUnknown: true,
          message:
            'Orca could not save the check. Review the original destination before taking another action.'
        })
      )
    }
    if (choice === 'approve' && typeof version !== 'string') {
      return { ok: false, message: 'Review the current request before approving it.' }
    }
    if (
      choice === 'approve' &&
      matches &&
      readAsks().some((row) => row.id === id && matches(row) && unboundOutsideDraft(row))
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
          matches(row) && ((choice === 'decline' && version === undefined) || matchesVersion(row))
      )
    if (!ask) {
      return { ok: false, message: 'This request is no longer available here.' }
    }
    notifyForkBotsChanged()
    if (choice === 'decline') {
      noteAskInChat(ask, `Your owner declined ${ask.id}: ${ask.summary}. It was not done.`)
      if (ask.method === SOUL_PROPOSAL_METHOD) {
        return recordSoulDecline(ask).then(() => ({ ok: true }))
      }
      if (ask.method === DELEGATION_CONTROL_PROPOSAL) {
        return recordDelegationControlDecline(ask).then(() => ({ ok: true }))
      }
      return { ok: true }
    }
    const decision =
      ask.method === SOUL_PROPOSAL_METHOD
        ? applyApprovedSoul(runtime, ask)
        : ask.method === DELEGATION_CONTROL_PROPOSAL
          ? applyApprovedDelegationControl(ask)
          : runApprovedAsk(ask, ownerCall(runtime))
    return decision
      .then((line): Answer => {
        noteAskInChat(ask, line)
        const ran = readAsks().find((entry) => entry.id === ask.id)
        return ran?.status === 'done'
          ? { ok: true }
          : {
              ok: false,
              message: line,
              ...(ran?.status === 'interrupted' && { outcomeUnknown: true })
            }
      })
      .finally(notifyForkBotsChanged)
  }
  ipc.handle('forkBots:declineAsk', (event: IpcMainInvokeEvent, args: unknown) =>
    answer(event, args, 'decline')
  )
  ipc.handle('forkBots:approveAsk', async (event: IpcMainInvokeEvent, args: unknown) =>
    answer(event, args, 'approve')
  )
  ipc.handle('forkBots:markAskChecked', (event: IpcMainInvokeEvent, args: unknown) =>
    answer(event, args, 'check')
  )
}
