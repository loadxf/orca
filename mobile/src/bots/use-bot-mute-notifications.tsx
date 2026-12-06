// A bot's Settings › Notifications › Mute notifications, as the desktop's: the paired computer's mute
// for the bot's home workspace, the same one its row menu toggles.
import { folderWorkspaceKey } from '../../../src/shared/workspace/identity/workspace-scope'
import { SwitchRow } from '../host-screen/workspace-options/workspace-option-rows'
import { useWorkspaceNotificationMutes } from '../host-screen/workspace-actions/use-workspace-notification-mutes'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import type { SettingsFeature } from './MobileBotSettingsRoot'

export function useBotMuteNotifications(settings: {
  client: RpcClient | null
  online: boolean
  routeBot: { bot: { folderWorkspaceId: string } }
  showToast: (message: string, durationMs?: number) => void
}): SettingsFeature {
  const t = useMobileTranslation()
  const { mutes, setMuted } = useWorkspaceNotificationMutes({
    client: settings.client,
    connState: settings.online ? 'connected' : 'disconnected',
    menuOpen: true,
    onError: settings.showToast
  })
  const workspaceId = folderWorkspaceKey(settings.routeBot.bot.folderWorkspaceId)
  // A computer too old to keep mutes answers none, so the row isn't offered.
  if (!mutes) {
    return { rows: [], page: null }
  }
  return {
    rows: [
      {
        key: 'mute',
        group: 'notifications',
        node: (
          <SwitchRow
            label={t('bots.settings.muteNotifications', 'Mute notifications')}
            detail={t(
              'bots.settings.muteNotificationsDetail',
              'Stop sending system notifications. Unread indicators still appear.'
            )}
            value={mutes[workspaceId] === true}
            disabled={!settings.online}
            onChange={(muted) => setMuted(workspaceId, muted)}
          />
        )
      }
    ],
    page: null
  }
}
