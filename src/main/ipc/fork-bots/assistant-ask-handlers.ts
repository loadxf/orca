// Plan 5.2 (A19): the window reads the assistant's asks and answers them. Only the window's main
// frame may, so script in the page (an add-on) can neither read nor answer them.
import type { IpcMainInvokeEvent } from 'electron'
import type {
  AssistantAsk,
  AssistantAskAnswer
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
import type { WillyDelegationView } from '../../../shared/fork-assistant/willy-delegation-scope'
import { willyDelegation } from '../../fork-assistant/willy-delegation'
import { readWillyAudit } from '../../fork-assistant/willy-owner-authority'
import { recoverProviderNotices } from '../../runtime/rpc/methods/provider-reconciliation-notices'
import { assistantBotId } from '../../fork-assistant/assistant-mark'
import { WILLY_BOT_ID } from '../../fork-assistant/willy-owner-identity'
import { isTrustedUIRenderer } from '../ui'
import { registerBotSoulEditor } from './bot-soul-editor'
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

function askId(args: unknown): string | null {
  return typeof args === 'object' && args !== null && 'id' in args && typeof args.id === 'string'
    ? args.id
    : null
}

export function registerAssistantAskHandlers(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService | undefined
): void {
  registerBotSoulEditor(ipc, runtime)
  ipc.handle(
    'forkBots:willyDelegation',
    async (event: IpcMainInvokeEvent, update?: unknown): Promise<WillyDelegationView | null> => {
      if (
        !runtime ||
        !fromMainFrame(event) ||
        !isTrustedUIRenderer(event.sender) ||
        assistantBotId() !== WILLY_BOT_ID
      ) {
        return null
      }
      const ledger = willyDelegation()
      if (!ledger) {
        return null
      }
      if (typeof update === 'boolean') {
        await ledger.setEnabled(update)
      } else if (typeof update === 'string') {
        await ledger.revokeByOwner(update)
      } else if (update !== undefined) {
        throw new Error('Invalid delegation setting.')
      }
      const audit = readWillyAudit()
      recoverProviderNotices(runtime, audit)
      return { enabled: ledger.enabled(), grants: ledger.list(), audit }
    }
  )
  ipc.handle('forkBots:listAsks', (event: IpcMainInvokeEvent): AssistantAsk[] =>
    fromMainFrame(event)
      ? waitingAsks().filter((ask) => {
          const exact = exactReview(ask.method)
          return !exact || (isTrustedUIRenderer(event.sender) && exact(ask, ask.fingerprint))
        })
      : []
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
  ipc.handle(
    'forkBots:declineAsk',
    (event: IpcMainInvokeEvent, args: unknown): Answer | Promise<Answer> => {
      const id = askId(args)
      if (!fromMainFrame(event) || !id) {
        return { ok: false, message: 'Answer asks in the Orca window.' }
      }
      const review = readAsks().find((entry) => entry.id === id)
      if (review && exactReview(review.method) && !isTrustedUIRenderer(event.sender)) {
        return { ok: false, message: 'Decline the proposal in the main Orca window.' }
      }
      const ask = claimAsk(id, 'decline')
      if (!ask) {
        return { ok: false, message: 'That ask was already answered or has expired.' }
      }
      noteAskInChat(ask, `Your owner declined ${ask.id}: ${ask.summary}. It was not done.`)
      notifyForkBotsChanged()
      if (ask.method === SOUL_PROPOSAL_METHOD) {
        return recordSoulDecline(ask).then(() => ({ ok: true }))
      }
      if (ask.method === DELEGATION_CONTROL_PROPOSAL) {
        return recordDelegationControlDecline(ask).then(() => ({ ok: true }))
      }
      return { ok: true }
    }
  )
  // Approved once: the claim turns the ask from waiting to running before it runs.
  ipc.handle(
    'forkBots:approveAsk',
    async (event: IpcMainInvokeEvent, args: unknown): Promise<Answer> => {
      const id = askId(args)
      if (!fromMainFrame(event) || !id || !runtime) {
        return { ok: false, message: 'Answer asks in the Orca window.' }
      }
      const review = readAsks().find((entry) => entry.id === id)
      const version =
        typeof args === 'object' && args !== null && 'version' in args ? args.version : undefined
      const exact = review && exactReview(review.method)
      if (review && exact && (!isTrustedUIRenderer(event.sender) || !exact(review, version))) {
        return { ok: false, message: 'Review the exact proposal in the main Orca window.' }
      }
      const ask = claimAsk(id, 'approve')
      if (!ask) {
        return { ok: false, message: 'That ask was already answered or has expired.' }
      }
      let line: string
      if (ask.method === SOUL_PROPOSAL_METHOD) {
        line = await applyApprovedSoul(runtime, ask)
      } else if (ask.method === DELEGATION_CONTROL_PROPOSAL) {
        line = await applyApprovedDelegationControl(ask)
      } else {
        line = await runApprovedAsk(ask, ownerCall(runtime))
      }
      noteAskInChat(ask, line)
      notifyForkBotsChanged()
      // The window hears a failed run too, not only the chat.
      const ran = readAsks().find((entry) => entry.id === ask.id)
      return ran?.status === 'failed' ? { ok: false, message: line } : { ok: true }
    }
  )
}
