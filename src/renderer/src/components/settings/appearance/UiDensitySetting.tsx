import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  normalizeUiDensity,
  type UiDensity
} from '../../../../../shared/app-lifecycle/appearance/ui-density'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsRow, SettingsSegmentedControl } from '../form-controls/SettingsFormControls'
import { useTranslate } from '@/i18n/use-translate'
import { getUiDensityEntries } from './appearance-ui-density-search'

/** Compact, Normal or Comfortable rows; beside UI zoom and beside chat Text size. */
export function UiDensitySetting({
  density,
  updateSettings,
  forceVisible
}: {
  density: UiDensity | undefined
  updateSettings: (updates: Partial<GlobalSettings>) => void
  forceVisible?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const entry = getUiDensityEntries()[0]!
  return (
    <SearchableSetting {...entry} forceVisible={forceVisible}>
      <SettingsRow
        label={entry.title}
        description={entry.description}
        control={
          <SettingsSegmentedControl<UiDensity>
            value={normalizeUiDensity(density)}
            onChange={(next) => updateSettings({ uiDensity: next })}
            options={[
              { value: 'compact', label: t('fork.density.compact', 'Compact') },
              { value: 'normal', label: t('fork.density.normal', 'Normal') },
              { value: 'comfortable', label: t('fork.density.comfortable', 'Comfortable') }
            ]}
            ariaLabel={entry.title}
          />
        }
      />
    </SearchableSetting>
  )
}
