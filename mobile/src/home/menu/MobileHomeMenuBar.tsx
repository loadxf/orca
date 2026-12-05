import { Settings, SquarePen } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { pressFeedbackStyle } from '../../components/controls/press-feedback'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

// The New chat pill's height; the New chat sheet's Start button takes the same place and size.
export const MENU_BAR_ACTION_HEIGHT = 44

/** The menu's foot: Settings at the left, New chat at the right, as in the Claude app. */
export function MobileHomeMenuBar(props: {
  bottomInset: number
  onOpenSettings: () => void
  /** Absent until something can start a chat. */
  onNewChat?: () => void
  onHeightChange: (height: number) => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const reduceMotion = useReduceMotion()
  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(props.bottomInset, spacing.md) }]}
      onLayout={(event) => props.onHeightChange(event.nativeEvent.layout.height)}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.settings', 'Settings')}
        onPress={props.onOpenSettings}
        hitSlop={4}
        style={({ pressed }) => [
          styles.settings,
          pressFeedbackStyle('button', pressed, { fill: colors.translucentFill, reduceMotion })
        ]}
      >
        <Settings size={20} color={colors.textSecondary} />
        <Text style={styles.settingsLabel}>{t('common.settings', 'Settings')}</Text>
      </Pressable>
      {props.onNewChat ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.menu.newChat', 'New chat')}
          onPress={props.onNewChat}
          hitSlop={4}
          style={({ pressed }) => [
            styles.newChat,
            pressFeedbackStyle('button', pressed, { fill: colors.translucentFill, reduceMotion })
          ]}
        >
          <SquarePen size={18} color={colors.onCreateActionFill} strokeWidth={2.2} />
          <Text style={styles.newChatLabel}>{t('home.menu.newChat', 'New chat')}</Text>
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
  settings: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MENU_BAR_ACTION_HEIGHT,
    paddingHorizontal: spacing.md,
    marginLeft: -spacing.md,
    borderRadius: radii.control
  },
  settingsLabel: { ...type.button, fontWeight: '500', color: colors.textPrimary },
  newChat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: MENU_BAR_ACTION_HEIGHT,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.createActionFill
  },
  newChatLabel: { ...type.button, color: colors.onCreateActionFill }
}))
