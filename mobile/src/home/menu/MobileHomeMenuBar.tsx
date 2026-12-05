import { Settings, SquarePen, X, type LucideIcon } from 'lucide-react-native'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { pressFeedbackStyle } from '../../components/controls/press-feedback'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

const ACTION_HEIGHT = 44

/** While New chat's choices are open, the bar's buttons cancel or start that chat. */
export type MenuBarChoosing = Readonly<{
  canStart: boolean
  starting: boolean
  onStart: () => void
  onCancel: () => void
}>

/**
 * The menu's foot: Settings at the left, New chat at the right, as in the Claude app. While choosing,
 * Settings becomes Cancel and New chat becomes Start chat in the same place.
 */
export function MobileHomeMenuBar(props: {
  bottomInset: number
  onOpenSettings: () => void
  /** Absent until something can start a chat. */
  onNewChat?: () => void
  choosing?: MenuBarChoosing | null
  onHeightChange: (height: number) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const reduceMotion = useReduceMotion()
  const { choosing } = props
  const quiet = choosing
    ? { label: t('common.cancel', 'Cancel'), icon: X, onPress: choosing.onCancel }
    : { label: t('common.settings', 'Settings'), icon: Settings, onPress: props.onOpenSettings }
  const QuietIcon: LucideIcon = quiet.icon
  const primary = choosing
    ? {
        label: t('home.menu.startChat', 'Start chat'),
        onPress: choosing.onStart,
        disabled: !choosing.canStart || choosing.starting
      }
    : props.onNewChat
      ? { label: t('home.menu.newChat', 'New chat'), onPress: props.onNewChat, disabled: false }
      : null
  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(props.bottomInset, spacing.md) }]}
      onLayout={(event) => props.onHeightChange(event.nativeEvent.layout.height)}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={quiet.label}
        onPress={quiet.onPress}
        hitSlop={4}
        style={({ pressed }) => [
          styles.quiet,
          pressFeedbackStyle('button', pressed, { fill: colors.translucentFill, reduceMotion })
        ]}
      >
        <QuietIcon size={20} color={colors.textSecondary} />
        <Text style={styles.quietLabel}>{quiet.label}</Text>
      </Pressable>
      {primary ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={primary.label}
          accessibilityState={{ disabled: primary.disabled, busy: choosing?.starting === true }}
          onPress={primary.onPress}
          disabled={primary.disabled}
          hitSlop={4}
          style={({ pressed }) => [
            styles.primary,
            primary.disabled && !choosing?.starting && styles.primaryDisabled,
            pressFeedbackStyle('button', pressed, { fill: colors.translucentFill, reduceMotion })
          ]}
        >
          {choosing?.starting ? (
            <ActivityIndicator size="small" color={colors.onCreateActionFill} />
          ) : (
            <SquarePen size={18} color={colors.onCreateActionFill} strokeWidth={2.2} />
          )}
          <Text style={styles.primaryLabel}>{primary.label}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.groupedPage
  },
  quiet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: ACTION_HEIGHT,
    paddingHorizontal: spacing.md,
    marginLeft: -spacing.md,
    borderRadius: radii.control
  },
  quietLabel: { ...type.button, fontWeight: '500', color: colors.textPrimary },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: ACTION_HEIGHT,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.createActionFill
  },
  primaryDisabled: { opacity: 0.45 },
  primaryLabel: { ...type.button, color: colors.onCreateActionFill }
}))
