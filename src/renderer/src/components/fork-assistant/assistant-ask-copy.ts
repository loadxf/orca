import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type {
  AssistantAsk,
  AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'
import { answerAssistantAsk, type AssistantAskChoice } from './use-assistant-asks'

let nextDecisionToast = 0

export function assistantAskTitle(ask: AssistantAsk): string {
  switch (ask.draftReview?.action) {
    case 'reply':
      return translate('fork.assistant.asks.reviewReply', 'Review reply')
    case 'handoff':
      return translate('fork.assistant.asks.reviewHandoff', 'Review handoff')
    case undefined:
      return translate('fork.assistant.asks.reviewRequest', 'Review request')
  }
}

export function assistantAskProcessing(choice: AssistantAskChoice): string {
  if (choice === 'check') {
    return translate('fork.assistant.asks.recordingCheck', 'Recording check…')
  }
  return choice === 'approve'
    ? translate('fork.assistant.asks.approving', 'Approving request…')
    : translate('fork.assistant.asks.declining', 'Declining request…')
}

export function assistantAskUnconfirmed(): string {
  return translate(
    'fork.assistant.asks.answerFailed',
    'Could not confirm the decision. Check the original request before taking another action.'
  )
}

export async function submitAssistantAsk(
  scope: AssistantAskScope,
  ask: AssistantAsk,
  choice: AssistantAskChoice
): Promise<void> {
  // Sonner delivers dismissals on later animation frames, so each attempt needs its own ID.
  const id = `assistant-decision:${++nextDecisionToast}`
  let uncertaintyDismissed = false
  const dismissUncertainty = () => {
    uncertaintyDismissed = true
    toast.dismiss(id)
  }
  const timer = window.setTimeout(
    () => toast.loading(assistantAskProcessing(choice), { id, description: undefined }),
    200
  )
  const failure =
    choice === 'check'
      ? translate('fork.assistant.asks.checkFailed', 'Could not mark the request checked')
      : choice === 'approve'
        ? translate('fork.assistant.asks.approveFailed', 'Approval did not complete')
        : translate('fork.assistant.asks.declineFailed', 'Decline did not complete')
  const warn = () => {
    if (uncertaintyDismissed) {
      return
    }
    toast.warning(
      choice === 'check'
        ? translate(
            'fork.assistant.asks.checkUnconfirmed',
            'Could not confirm the request was marked checked'
          )
        : choice === 'approve'
          ? translate('fork.assistant.asks.approvalUnconfirmed', 'Approval could not be confirmed')
          : translate('fork.assistant.asks.declineUnconfirmed', 'Decline could not be confirmed'),
      { id, description: assistantAskUnconfirmed() }
    )
  }
  try {
    const result = await answerAssistantAsk(scope, ask, choice, dismissUncertainty)
    if (result.ok) {
      toast.success(
        choice === 'check'
          ? translate('fork.assistant.asks.checked', 'Request marked checked')
          : choice === 'approve'
            ? translate('fork.assistant.asks.approved', 'Request approved')
            : translate('fork.assistant.asks.declined', 'Request declined'),
        { id, description: undefined }
      )
    } else if (!('ignored' in result)) {
      if (result.outcomeUnknown) {
        warn()
      } else {
        toast.error(failure, { id, description: result.message })
      }
    }
  } catch {
    warn()
  } finally {
    window.clearTimeout(timer)
  }
}
