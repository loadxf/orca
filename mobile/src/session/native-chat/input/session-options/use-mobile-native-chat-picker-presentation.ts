import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { sendForkChatStatusCheck } from '../../../../fork-bots/fork-chat-status-prompt'
import { useMobileForkChatContext } from '../../../../fork-bots/mobile-fork-chat-context'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import {
  useMobileWorkerChat,
  useMobileWorkerChatKnown
} from '../../../tabs/mobile-worker-auto-close'
import type { MobileNativeChatSendIntent } from '../../composer/delivery/mobile-native-chat-send'
import {
  SESSION_OPTIONS_HOME,
  type MobileNativeChatPickerPresentation
} from './MobileNativeChatSessionOptionPickers'
import type { MobileNativeChatSessionOptionsController } from './use-mobile-native-chat-session-options'

/** The composer's open option picker and its Get status. Each new request from the host opens its
 *  page; a chat list's long-press opens the options sheet once the chat has settings to show, or
 *  sends Get status once the composer could send it, and is spent either way. */
export function useMobileNativeChatPickerPresentation(
  options:
    | Pick<MobileNativeChatSessionOptionsController, 'optionPickerRequest' | 'snapshot'>
    | undefined,
  status: {
    send: (text: string, intent?: MobileNativeChatSendIntent) => Promise<boolean>
    goal: string | null | undefined
    /** The composer could send now (connected, nothing ahead of it, the send its own); null for a
     *  queued message's editor, which takes no ask. */
    ready: boolean | null
  }
) {
  const request = options?.optionPickerRequest
  const [picker, setPicker] = useState<MobileNativeChatPickerPresentation | null>(null)
  const [lastRequest, setLastRequest] = useState(request)
  if (request && lastRequest !== request) {
    setLastRequest(request)
    setPicker({ page: request.id, refocus: false })
  }
  const chat = useMobileForkChatContext()
  const t = useMobileTranslation()
  const worker = useMobileWorkerChat(chat?.sessionId)
  // A cold-opened chat waits for its host to say whether it is a worker's, which has no Get status.
  const workerKnown = useMobileWorkerChatKnown(chat?.sessionId)
  const getStatus = () => sendForkChatStatusCheck(status.send, t, status.goal)
  const ask = status.ready === null ? null : (chat?.chatPanel ?? null)
  const ready =
    ask?.chatPanel === 'options'
      ? options?.snapshot.some((entry) => entry.id !== 'interactionMode' && entry.settable) === true
      : worker || (workerKnown && status.ready === true)
  const run = useEffectEvent((kind: 'options' | 'status') => {
    if (kind === 'options') {
      setPicker({ page: SESSION_OPTIONS_HOME, refocus: false })
    } else if (!worker) {
      void getStatus().then((sent) => {
        if (!sent) {
          chat?.showToast?.(t('fork.getStatus.failed', 'Couldn’t send the status check'))
        }
      })
    }
  })
  // Each ask runs once, however often its effect does.
  const taken = useRef<object | null>(null)
  useEffect(() => {
    if (ask && ready && taken.current !== ask) {
      taken.current = ask
      ask.opened()
      run(ask.chatPanel)
    }
  }, [ask, ready])
  return [picker, setPicker, getStatus] as const
}
