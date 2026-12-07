import {
  Activity,
  ArrowLeftRight,
  Check,
  Forward,
  SlidersHorizontal,
  type LucideIcon
} from 'lucide-react-native'
import type { ActionSheetAction } from '../components/sheets/ActionSheetModal'
import type { Translate } from '../i18n/mobile-i18n'
import type { MobileSessionChatPanelTarget } from '../session/mobile-session-item-target'

export type ForkChatMenuHandlers = {
  /** Opens the chat and sends its status check there; absent on a worker's chat, as in the chat. */
  onGetStatus?: () => void
  /** Opens the chat on its options sheet (model, effort, permissions). */
  onChatOptions?: () => void
  onSwitchProvider: () => void
  onHandoffToBot: () => void
  /** Absent while the chat is working. */
  onFinish?: () => void
}

/** A thread's long-press sheet opens with its chat's own actions, as the chat's model sheet does.
 *  `opens` says how the sheet makes room for the Switch and Handoff pages. */
export function forkChatMenuActions(
  handlers: ForkChatMenuHandlers,
  t: Translate,
  opens: 'in-sheet' | 'after-close'
): ActionSheetAction[] {
  const page = opens === 'in-sheet' ? { skipAutoClose: true } : { closeBeforePress: true }
  // Both leave the list for the chat, so the sheet goes first.
  const inChat = (id: string, label: string, icon: LucideIcon, onPress?: () => void) =>
    onPress ? [{ id, group: 'chat', label, icon, closeBeforePress: true, onPress }] : []
  return [
    ...inChat(
      'forkGetStatus',
      t('fork.getStatus.menuItem', 'Get status'),
      Activity,
      handlers.onGetStatus
    ),
    ...inChat(
      'forkChatOptions',
      t('chat.sessionOptionPickers.title', 'Chat options'),
      SlidersHorizontal,
      handlers.onChatOptions
    ),
    {
      id: 'forkSwitchProvider',
      group: 'chat',
      label: t('fork.switchModel.menuItem', 'Switch provider…'),
      icon: ArrowLeftRight,
      navigates: true,
      ...page,
      onPress: handlers.onSwitchProvider
    },
    {
      id: 'forkHandoffToBot',
      group: 'chat',
      label: t('fork.handoffBot.menuItem', 'Handoff to bot…'),
      icon: Forward,
      navigates: true,
      ...page,
      onPress: handlers.onHandoffToBot
    },
    ...(handlers.onFinish
      ? [
          {
            id: 'forkFinish',
            group: 'chat',
            label: t('fork.finishChat.action', 'Finalize Chat'),
            icon: Check,
            onPress: handlers.onFinish
          }
        ]
      : [])
  ]
}

/** A list's Get status and Chat options for one chat: each opens the chat with its ask, which the
 *  chat runs there. A worker's chat has no Get status, as its own composer has none. */
export function chatPanelActions(
  sessionId: string,
  worker: boolean,
  open: (ask: MobileSessionChatPanelTarget) => void
): Pick<ForkChatMenuHandlers, 'onGetStatus' | 'onChatOptions'> {
  return {
    ...(worker ? {} : { onGetStatus: () => open({ chatPanel: 'status', sessionId }) }),
    onChatOptions: () => open({ chatPanel: 'options', sessionId })
  }
}
