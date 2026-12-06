// Settings › Computers: each paired computer, opening the settings that live on it (its bots,
// connections, accounts, automations and plugins), as the desktop's own Settings shows them.
import { useEffect, useState } from 'react'
import { loadHosts, peekHosts } from '../../host-catalog/host-store'
import type { HostProfile } from '../../host-catalog/host-profile'
import { useHostDisplay } from '../../host-descriptors/use-host-display'
import { MachineGlyph } from '../../home/MobileHomeDesktopRow'
import { LIST_LEADING_INSET, ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { SettingsSection } from '../settings-screen-frame'

function ComputerRow({
  host,
  detail,
  onPress
}: {
  host: HostProfile
  detail?: string
  onPress: () => void
}) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const display = useHostDisplay(host)
  return (
    <ListRow
      leading={<MachineGlyph kind={display.machineKind} size={18} color={colors.textSecondary} />}
      title={host.name}
      subtitle={
        detail ??
        t('settings.computer.rowDetail', 'Bots, MCP servers, accounts, automations and plugins')
      }
      subtitleLines={1}
      navigates
      onPress={onPress}
    />
  )
}

/** `title`, `detail` and `footer` let another page list the computers for one of their settings. */
export function SettingsComputersSection({
  push,
  title,
  detail,
  footer
}: {
  push: (route: string) => void
  title?: string
  detail?: string
  footer?: string
}) {
  const t = useMobileTranslation()
  const [hosts, setHosts] = useState<HostProfile[]>(() => peekHosts() ?? [])
  useEffect(() => {
    void loadHosts().then(setHosts)
  }, [])
  if (hosts.length === 0) {
    return null
  }
  return (
    <SettingsSection
      title={title ?? t('settings.computer.sectionTitle', 'Computers')}
      footer={footer}
      separatorInset={LIST_LEADING_INSET}
    >
      {hosts.map((host) => (
        <ComputerRow
          key={host.id}
          host={host}
          detail={detail}
          onPress={() => push(`/computer-settings?hostId=${encodeURIComponent(host.id)}`)}
        />
      ))}
    </SettingsSection>
  )
}
