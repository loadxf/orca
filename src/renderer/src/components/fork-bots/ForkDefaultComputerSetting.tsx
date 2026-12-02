// Settings › Bots: the computer bots' projects use unless a project names its own (plan 6.1).
import { useTranslate } from '@/i18n/use-translate'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { HostCombobox } from '../host-picker/HostCombobox'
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
        <HostCombobox
          value={settings?.defaultComputer ?? LOCAL_EXECUTION_HOST_ID}
          disabled={!settings || computers.list.length < 2}
          onChange={(computer) =>
            void writeForkBotsSetting('bots.fork.setDefaultComputer', { computer })
          }
          options={computers.list.map((computer) => ({
            id: computer.hostId,
            label: computer.runsBots
              ? computer.label
              : t('fork.bots.computer.notForBotsYet', '{{computer}} (not available for bots yet)', {
                  computer: computer.label
                }),
            disabled: !computer.runsBots
          }))}
          ariaLabel={label}
          size="sm"
          className="min-w-44"
        />
      }
    />
  )
}
