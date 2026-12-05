import { ArrowLeftRight, Check, Forward } from 'lucide-react-native'
import type { ActionSheetAction } from '../components/sheets/ActionSheetModal'
import type { Translate } from '../i18n/mobile-i18n'

export type ForkChatMenuHandlers = {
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
  return [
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
