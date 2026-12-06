import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsEmptyRow, SettingsSection } from '../settings-screen-frame'

/** A computer link naming no computer this phone is paired with, e.g. one removed since. */
export function ComputerNotFound() {
  const t = useMobileTranslation()
  return (
    <SettingsSection first>
      <SettingsEmptyRow>
        {t('settings.computer.notFound', 'This phone isn’t paired with that computer anymore.')}
      </SettingsEmptyRow>
    </SettingsSection>
  )
}
