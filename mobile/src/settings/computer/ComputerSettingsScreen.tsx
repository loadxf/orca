// Settings › a paired computer: its own settings, grouped and named as the desktop's Settings groups
// them, so each is found in the same place. Every change is written on that computer.
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Blocks, CalendarClock, Plug, UserCog } from 'lucide-react-native'
import { MCP_SERVERS_RUNTIME_CAPABILITY } from '../../../../src/shared/mcp-servers/mcp-servers-capability'
import { useOpenMobileAccounts } from '../../accounts/use-open-mobile-accounts'
import { useOpenMobileAutomations } from '../../automations/use-open-mobile-automations'
import { TransientToast, useTransientToast } from '../../components/feedback/TransientToast'
import { LIST_LEADING_INSET, ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useOpenHostStackRoute } from '../../navigation/use-open-host-stack-route'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { SettingsNote, SettingsScreen, SettingsSection } from '../settings-screen-frame'
import { ComputerBotsSection } from './ComputerBotsSection'
import { ComputerChatSection } from './ComputerChatSection'
import { ComputerNotFound } from './ComputerNotFound'
import { useComputerSettings } from './use-computer-settings'

export function ComputerSettingsScreen({ hostId }: { hostId: string }) {
  const t = useMobileTranslation()
  const router = useRouter()
  const colors = useMobileColors()
  const computer = useComputerSettings(hostId)
  const { message, showToast } = useTransientToast()
  const insets = useSafeAreaInsets()
  const openAccounts = useOpenMobileAccounts()
  const openAutomations = useOpenMobileAutomations()
  const openHostStackRoute = useOpenHostStackRoute()
  const offline = !computer.online
  const mcpServers = computer.capabilities?.includes(MCP_SERVERS_RUNTIME_CAPABILITY) === true
  const icon = (Icon: typeof Plug) => <Icon size={18} color={colors.textSecondary} />
  if (computer.unknown) {
    return (
      <SettingsScreen title={t('settings.computer.title', 'Computer')} onBack={() => router.back()}>
        <ComputerNotFound />
      </SettingsScreen>
    )
  }
  return (
    <SettingsScreen
      title={computer.host?.name ?? t('settings.computer.title', 'Computer')}
      onBack={() => router.back()}
      overlays={<TransientToast message={message} bottomInset={insets.bottom} />}
    >
      {offline ? (
        <SettingsNote>
          {t(
            'settings.computer.offline',
            'This computer is offline. Its settings open once the phone reaches it.'
          )}
        </SettingsNote>
      ) : null}
      <ComputerBotsSection
        hostId={hostId}
        client={computer.client}
        online={computer.online}
        bots={computer.bots}
        refresh={computer.refresh}
        showToast={showToast}
      />
      <ComputerChatSection
        client={computer.client}
        online={computer.online}
        reads={computer.reads}
        showToast={showToast}
      />
      <SettingsSection
        title={t('settings.computer.capabilities', 'AI Capabilities')}
        separatorInset={LIST_LEADING_INSET}
      >
        {mcpServers ? (
          <ListRow
            leading={icon(Plug)}
            title={t('settings.computer.mcpServers', 'MCP servers')}
            navigates
            disabled={offline}
            onPress={() => openHostStackRoute(hostId, { name: '[hostId]/mcp', params: { hostId } })}
          />
        ) : null}
        <ListRow
          leading={icon(UserCog)}
          title={t('settings.computer.accounts', 'AI Provider Accounts')}
          navigates
          disabled={offline}
          onPress={() => openAccounts(hostId)}
        />
      </SettingsSection>
      <SettingsSection
        title={t('settings.computer.workflows', 'Workflows')}
        separatorInset={LIST_LEADING_INSET}
      >
        <ListRow
          leading={icon(CalendarClock)}
          title={t('settings.computer.automations', 'Automations')}
          navigates
          disabled={offline}
          onPress={() => openAutomations(hostId)}
        />
      </SettingsSection>
      <SettingsSection
        title={t('settings.computer.experimental', 'Experimental')}
        separatorInset={LIST_LEADING_INSET}
      >
        <ListRow
          leading={icon(Blocks)}
          title={t('settings.computer.plugins', 'Plugins')}
          navigates
          disabled={offline}
          onPress={() => router.push({ pathname: '/computer-plugins', params: { hostId } })}
        />
      </SettingsSection>
    </SettingsScreen>
  )
}
