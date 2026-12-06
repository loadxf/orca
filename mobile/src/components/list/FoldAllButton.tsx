import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react-native'
import { Pressable, Text } from 'react-native'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { feedback, pressedStyle, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

// A real 44 pt box (React Native Web ignores hitSlop), pulled back so the line it sits on keeps its height.
const TARGET = 44
const OVERHANG = -(TARGET - type.buttonCompact.lineHeight) / 2

/** Folds every group of a list at once, or opens them all once every one is folded. */
export function FoldAllButton(props: {
  allCollapsed: boolean
  onPress: () => void
  /** Until the folds it would change are known. */
  disabled?: boolean
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const label = props.allCollapsed
    ? t('common.expandAll', 'Expand all')
    : t('common.collapseAll', 'Collapse all')
  const Icon = props.allCollapsed ? ChevronsUpDown : ChevronsDownUp
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: props.disabled === true }}
      disabled={props.disabled}
      style={({ pressed }) => [
        styles.button,
        props.disabled && styles.disabled,
        pressed && pressedStyle
      ]}
    >
      <Icon size={14} color={colors.accentBlue} strokeWidth={2.2} />
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
    minHeight: TARGET,
    marginVertical: OVERHANG,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm
  },
  disabled: { opacity: feedback.disabledOpacity },
  label: { ...type.buttonCompact, color: colors.accentBlue }
}))
