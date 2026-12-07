import { MobileSegmentedControl } from '../components/controls/MobileSegmentedControl'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { setMobileDensity } from '../theme/mobile-density'
import { useMobileDensity } from '../theme/themed-styles'
import { StackedRow } from './native-chat-text-controls'

/** Compact, Normal or Comfortable rows across the app; shared by Settings and a chat's Text size sheet. */
export function MobileDensityRow() {
  const t = useMobileTranslation()
  const density = useMobileDensity()
  const title = t('settings.density.title', 'Density')
  return (
    <StackedRow title={title}>
      {/* Widens a segment and scrolls where "Comfortable" would cut, as on a closed Duo beside its side column. */}
      <MobileSegmentedControl
        segments={[
          { value: 'compact', label: t('settings.density.compact', 'Compact') },
          { value: 'normal', label: t('settings.density.normal', 'Normal') },
          { value: 'comfortable', label: t('settings.density.comfortable', 'Comfortable') }
        ]}
        selected={density}
        onSelect={(next) => void setMobileDensity(next)}
        scrollWhenCrowded
        largeTargets
        accessibilityLabel={title}
        testIDPrefix="ui-density-"
      />
    </StackedRow>
  )
}
