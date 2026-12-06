// What turning on a plugin that runs code lets it do, shown before the computer is asked to, as the
// desktop's review and the CLI's approval show it; Turn on sends that approval's fingerprint.
import { ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsSection } from '../settings-screen-frame'
import type { PhonePluginApproval } from './computer-settings-operations'

/** A capability of one kind can repeat for other targets with the same words: each shows once. */
function uniqueBy<Item>(items: readonly Item[], keyOf: (item: Item) => string): Item[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = keyOf(item)
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

export function ComputerPluginApproval(props: {
  approval: PhonePluginApproval
  busy: boolean
  onApprove: () => void
  onCancel: () => void
}) {
  const t = useMobileTranslation()
  const { approval } = props
  const { grants } = approval
  return (
    <>
      <SettingsSection
        first
        title={t('settings.computer.pluginApproveTitle', 'Turn on {{name}} {{version}}?', {
          name: approval.name,
          version: approval.version
        })}
        footer={approval.why}
      >
        <ListRow
          title={t('settings.computer.pluginRuns', 'What it runs')}
          subtitle={grants.executionDescription}
          subtitleLines={4}
        />
        {uniqueBy(grants.capabilities, (capability) => capability.kind).map((capability) => (
          <ListRow
            key={capability.kind}
            title={capability.kind}
            subtitle={capability.description}
            subtitleLines={4}
          />
        ))}
        {uniqueBy(
          grants.replacements ?? [],
          (replacement) => `${replacement.command}:${replacement.action}`
        ).map((replacement) => (
          <ListRow
            key={`replaces:${replacement.command}:${replacement.action}`}
            title={replacement.command}
            subtitle={t(
              'settings.computer.pluginReplaces',
              'Runs instead of Orca’s own {{action}}',
              { action: replacement.action }
            )}
            subtitleLines={2}
          />
        ))}
        {uniqueBy(grants.contributions, (item) => `${item.kind}:${item.name}`).map((item) => (
          <ListRow key={`${item.kind}:${item.name}`} title={item.name} subtitle={item.kind} />
        ))}
      </SettingsSection>
      <SettingsSection>
        <ListRow
          title={t('settings.computer.pluginApprove', 'Turn on')}
          accent
          busy={props.busy}
          disabled={props.busy}
          onPress={props.onApprove}
          accessibilityRole="button"
        />
        <ListRow
          title={t('settings.computer.pluginCancel', 'Cancel')}
          disabled={props.busy}
          onPress={props.onCancel}
          accessibilityRole="button"
        />
      </SettingsSection>
    </>
  )
}
