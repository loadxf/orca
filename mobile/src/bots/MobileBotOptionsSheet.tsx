// A bot's long-press options, as the desktop's row menu offers them where the phone can act: a new
// chat, its Home Chat, its Items and Settings, Mute and Pause. Rename and Delete live in Settings.
import {
  Bell,
  BellOff,
  House,
  ListChecks,
  Pause,
  Play,
  Settings,
  SquarePen
} from 'lucide-react-native'
import { useState } from 'react'
import { chatPaneKey } from '../../../src/shared/agent-session/view/chat-pane-address'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../src/shared/execution-host/execution-host'
import { ActionSheetModal, type ActionSheetAction } from '../components/sheets/ActionSheetModal'
import { useWorkspaceNotificationMutes } from '../host-screen/workspace-actions/use-workspace-notification-mutes'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { triggerError } from '../platform/haptics/haptics'
import {
  mobileSessionBotItemsTarget,
  mobileSessionBotSettingsTarget
} from '../session/mobile-session-item-target'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { botUpdate } from './bot-sheet-operations'
import type { PhoneBot } from './host-bots-operations'
import { botHomeWorktreeId, requestBotHomeChat } from './host-bots-read'
import { botSaveErrorMessage } from './mobile-bot-sheet-copy'
import { botPlaceClient } from './use-open-bot-home'
import { useStartBotChat } from './use-start-bot-chat'

export type BotOptionsTarget = {
  bot: Pick<PhoneBot, 'id' | 'name' | 'folderWorkspaceId' | 'paused'>
  pairedHostId: string
  executionHost: ExecutionHostId
  hostLabel: string
  /** The paired computer's client while it and the bot's computer are reachable; null otherwise. */
  paired: RpcClient | null
}

/** What opens the bot's home where the sheet's list lives: Home's native route, or the computer
 *  page's own in-page navigation; `paneKey` picks a chat, `botItem` its panel. */
export type BotHomeOpener = (
  target: BotOptionsTarget,
  request: { paneKey?: string; botItem?: string }
) => void

// A disconnect fails at once; a computer that never answers frees the sheet's open after this.
const OPEN_OPTIONS = { failWhenDisconnected: true, timeoutMs: 20_000 }

export function MobileBotOptionsSheet(props: {
  /** The bot whose options show; null while closed. */
  target: BotOptionsTarget | null
  onClose: () => void
  openHome: BotHomeOpener
  /** Says why a write failed: an alert natively, the page's toast in the web shell. */
  reportError: (message: string) => void
}) {
  const t = useMobileTranslation()
  const startBotChat = useStartBotChat()
  // The last bot shown stays drawn while the sheet slides away.
  const [shown, setShown] = useState(props.target)
  if (props.target && props.target !== shown) {
    setShown(props.target)
  }
  const target = props.target ?? shown
  const visible = props.target !== null
  // The paired computer's mute for the bot's home, as its row menu there toggles; a relayed
  // server's bot's home is not one of the paired computer's workspaces.
  const local = target?.executionHost === LOCAL_EXECUTION_HOST_ID
  const { mutes, setMuted } = useWorkspaceNotificationMutes({
    client: local ? (target?.paired ?? null) : null,
    connState: target?.paired ? 'connected' : 'disconnected',
    menuOpen: visible,
    onError: props.reportError
  })
  if (!target) {
    return null
  }
  const { bot } = target
  const place = { pairedHostId: target.pairedHostId, executionHost: target.executionHost }
  const { paired } = target
  const online = paired !== null
  const client = paired ? botPlaceClient(paired, place) : null
  // Both go through the bot-chat starter: one at a time per bot, the latest tap wins, and none
  // opens once the list that asked is gone or unfocused.
  const startChat = (kind: 'new' | 'home', ask?: (client: RpcClient) => Promise<string>) =>
    void startBotChat({
      key: `${target.executionHost}\nbot:${bot.id}\n${kind}`,
      client,
      hostLabel: target.hostLabel,
      botId: bot.id,
      ask,
      reportError: props.reportError,
      open: (sessionId) => props.openHome(target, { paneKey: chatPaneKey(sessionId) })
    })
  // Always a new blank chat, whatever a tap on the row opens where the list is (Needs me's waiting chat).
  const newChat = () => startChat('new')
  const openHomeChat = () =>
    startChat('home', (homeClient) => requestBotHomeChat(homeClient, bot.id, OPEN_OPTIONS))
  const setPaused = async (paused: boolean) => {
    if (!target.paired) {
      return
    }
    try {
      botUpdate.interpret(
        await botUpdate.request(
          botPlaceClient(target.paired, place),
          { botId: bot.id, updates: { paused } },
          { failWhenDisconnected: true }
        )
      )
    } catch (error) {
      triggerError()
      props.reportError(botSaveErrorMessage(error, target.hostLabel))
    }
  }
  const workspaceId = botHomeWorktreeId(bot)
  const muted = mutes?.[workspaceId] === true
  const actions: ActionSheetAction[] = [
    {
      id: 'new-chat',
      label: t('home.menu.newChat', 'New chat'),
      icon: SquarePen,
      disabled: !online,
      closeBeforePress: true,
      onPress: newChat
    },
    {
      id: 'home-chat',
      label: t('bots.options.openHomeChat', 'Open Home Chat'),
      icon: House,
      disabled: !online,
      closeBeforePress: true,
      onPress: openHomeChat
    },
    {
      id: 'items',
      label: t('bots.settings.items', 'Items'),
      icon: ListChecks,
      // Items and Settings open over the bot's home, whose panel reads from its computer.
      disabled: !online,
      closeBeforePress: true,
      onPress: () => props.openHome(target, { botItem: mobileSessionBotItemsTarget() })
    },
    {
      id: 'settings',
      label: t('bots.sheet.settings', 'Settings'),
      icon: Settings,
      disabled: !online,
      closeBeforePress: true,
      onPress: () => props.openHome(target, { botItem: mobileSessionBotSettingsTarget() })
    },
    // A computer too old to keep mutes answers none, so Mute isn't offered.
    ...(mutes
      ? [
          {
            id: 'mute',
            label: muted
              ? t('hostScreen.hostScreenOverlays.unmuteNotifications', 'Unmute notifications')
              : t('hostScreen.hostScreenOverlays.muteNotifications', 'Mute notifications'),
            icon: muted ? Bell : BellOff,
            disabled: !online,
            onPress: () => setMuted(workspaceId, !muted)
          }
        ]
      : []),
    {
      id: 'pause',
      label: bot.paused
        ? t('bots.options.resume', 'Resume bot')
        : t('bots.options.pause', 'Pause bot'),
      icon: bot.paused ? Play : Pause,
      disabled: !online,
      onPress: () => void setPaused(!bot.paused)
    }
  ]
  return (
    <ActionSheetModal
      visible={visible}
      title={bot.name}
      actions={actions}
      onClose={props.onClose}
    />
  )
}
