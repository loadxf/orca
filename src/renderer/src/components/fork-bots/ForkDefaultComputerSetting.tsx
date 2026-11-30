// Settings › Bots: the computer bots' projects use unless a project names its own (plan 6.1).
import { useTranslate } from '@/i18n/use-translate'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { SettingsRow } from '../settings/form-controls/SettingsFormControls'
import { useForkBotsSettings, writeForkBotsSetting } from './use-fork-bots-settings'
import { useForkComputers } from './use-fork-computers'

export function ForkDefaultComputerSetting(): React.JSX.Element {
  const t = useTranslate()
  const settings = useForkBotsSettings()
  const computers = useForkComputers()
  const label = t('fork.bots.defaultComputer.label', 'Default computer')
  return (
    <SettingsRow
      label={label}
      description={
        computers.list.length > 1
          ? t(
              'fork.bots.defaultComputer.descriptionMany',
              'Projects use this computer for their bots unless they name their own. Bots run on this computer only for now.'
            )
          : t(
              'fork.bots.defaultComputer.descriptionOne',
              'Orca knows one computer, so projects use it for their bots.'
            )
      }
      control={
        <Select
          value={settings?.defaultComputer}
          disabled={!settings || computers.list.length < 2}
          onValueChange={(computer) =>
            void writeForkBotsSetting('bots.fork.setDefaultComputer', { computer })
          }
        >
          <SelectTrigger size="sm" className="min-w-44" aria-label={label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {computers.list.map((computer) => (
              <SelectItem
                key={computer.hostId}
                value={computer.hostId}
                disabled={!computer.runsBots}
              >
                {computer.runsBots
                  ? computer.label
                  : t(
                      'fork.bots.computer.notForBotsYet',
                      '{{computer}} (not available for bots yet)',
                      {
                        computer: computer.label
                      }
                    )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    />
  )
}
