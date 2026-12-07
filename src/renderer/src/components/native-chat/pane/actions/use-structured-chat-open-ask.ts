import type { Dispatch, SetStateAction } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import type { AgentType } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import type { SessionOptionDescriptor } from '../../../../../../shared/native-chat/input/native-chat-session-options'
import { useForkChatOpenAsk } from '../../../fork-bots/fork-chat-open-ask'
import { forkChatStatusPrompt } from '../../../fork-bots/fork-chat-status-prompt'
import type { NativeChatStructuredComposerTransport } from '../../composer/submit/native-chat-structured-composer-transport'
import { sendNativeChatStructuredUserText } from '../../composer/submit/native-chat-structured-user-action'
import type { NativeChatOptionPickerRequest } from '../../session/options/controls/native-chat-option-picker-request'

/**
 * An open chat's side of a chat row's ask: Get status sends what the model menu's Get status sends,
 * and Chat options opens that menu, each once the chat is in front, loaded and showing its composer.
 */
export function useStructuredChatOpenAsk(
  pane: { sessionId: string; agent: AgentType },
  controller: { optionSnapshot: readonly SessionOptionDescriptor[] },
  transport: NativeChatStructuredComposerTransport,
  setOptionPickerRequest: Dispatch<SetStateAction<NativeChatOptionPickerRequest | null>>,
  state: { ready: boolean; viewKind: string; goal: string | undefined }
): void {
  const t = useTranslate()
  useForkChatOpenAsk(pane.sessionId, (ask) => {
    if (!state.ready || (state.viewKind !== 'ready' && state.viewKind !== 'empty')) {
      return false
    }
    if (ask === 'status') {
      sendNativeChatStructuredUserText(
        pane.agent,
        transport,
        forkChatStatusPrompt(t, state.goal),
        () => toast.error(t('fork.getStatus.failed', 'Couldn’t send the status check'))
      )
      return true
    }
    if (!controller.optionSnapshot.some((option) => option.category === 'model')) {
      return false
    }
    setOptionPickerRequest({ id: 'model', consume: () => setOptionPickerRequest(null) })
    return true
  })
}
