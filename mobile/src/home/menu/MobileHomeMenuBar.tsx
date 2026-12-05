import { ArrowUp, Settings, SquarePen, X, type LucideIcon } from 'lucide-react-native'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { pressFeedbackStyle } from '../../components/controls/press-feedback'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { feedback, radii, spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

const QUIET_SIZE = 48
const PRIMARY_SIZE = 56

/** While New chat's choices are open, the bar's buttons cancel or start that chat. */
export type MenuBarChoosing = Readonly<{
  canStart: boolean
  starting: boolean
  onStart: () => void
  onCancel: () => void
}>

/**
 * The menu's foot, as in the Claude app: a round Settings button at the left and the dark New chat
 * button at the right. While choosing, they become Cancel and Start chat in the same places.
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
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { choosing } = props
  const quiet = choosing
    ? { label: t('common.cancel', 'Cancel'), icon: X, onPress: choosing.onCancel }
    : { label: t('common.settings', 'Settings'), icon: Settings, onPress: props.onOpenSettings }
  const QuietIcon: LucideIcon = quiet.icon
  const primary = choosing
    ? {
        label: t('home.menu.startChat', 'Start chat'),
        icon: ArrowUp,
        onPress: choosing.onStart,
        disabled: !choosing.canStart || choosing.starting
      }
    : props.onNewChat
      ? {
          label: t('home.menu.newChat', 'New chat'),
          icon: SquarePen,
          onPress: props.onNewChat,
          disabled: false
        }
      : null
  const PrimaryIcon: LucideIcon | undefined = primary?.icon
  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: Math.max(props.bottomInset, spacing.md) },
        // On a wide screen the bar keeps to the menu's column, as its header does.
        isWideLayout && { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' }
      ]}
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
        <QuietIcon size={20} color={colors.textPrimary} />
      </Pressable>
      {primary && PrimaryIcon ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={primary.label}
          accessibilityState={{ disabled: primary.disabled, busy: choosing?.starting === true }}
          onPress={primary.onPress}
          disabled={primary.disabled}
          hitSlop={4}
          style={({ pressed }) => [
            styles.primary,
            pressFeedbackStyle('button', pressed, { fill: colors.translucentFill, reduceMotion }),
            // After the press feedback, whose resting opacity would undo the dimming.
            primary.disabled && !choosing?.starting && styles.primaryDisabled
          ]}
        >
          {choosing?.starting ? (
            <ActivityIndicator size="small" color={colors.onCreateActionFill} />
          ) : (
            <PrimaryIcon size={22} color={colors.onCreateActionFill} strokeWidth={2.2} />
          )}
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
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    backgroundColor: colors.groupedPage
  },
  quiet: {
    width: QUIET_SIZE,
    height: QUIET_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.floatingCardBorder,
    backgroundColor: colors.sheetGroup
  },
  primary: {
    width: PRIMARY_SIZE,
    height: PRIMARY_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.createActionFill
  },
  primaryDisabled: { opacity: feedback.disabledOpacity }
}))
