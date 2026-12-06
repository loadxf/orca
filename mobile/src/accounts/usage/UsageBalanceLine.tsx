import { Text } from 'react-native'
import { formatCurrencyAmount } from '../../../../src/shared/agent-usage/display/currency-format'
import type { ProviderRateLimits } from '../accounts-snapshot'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { readBalanceOnlyUsage } from './usage-balance'

/** The balance a prepaid provider reports in place of usage bars. */
export function UsageBalanceLine({ limits }: { limits: ProviderRateLimits | null }) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const balance = readBalanceOnlyUsage(limits)
  if (!balance) {
    return null
  }
  return (
    <Text style={styles.balance} numberOfLines={1}>
      {t('accounts.usage.balance', 'Balance {{amount}}', {
        amount: formatCurrencyAmount(balance.amount, balance.currencyCode)
      })}
    </Text>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  balance: {
    ...type.rowSubtitle,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: spacing.xs
  }
}))
