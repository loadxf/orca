import {
  ArrowUp,
  PanelLeft,
  Search,
  Settings,
  SquarePen,
  X,
  type LucideIcon
} from 'lucide-react-native'
import type { ReactElement } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { pressFeedbackStyle } from '../../components/controls/press-feedback'
import { NAV_BAR_RAIL_BUTTON_SIZE } from '../../components/nav-bar/NavBarButton'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { feedback, radii, spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

export const MENU_QUIET_BUTTON_SIZE = NAV_BAR_RAIL_BUTTON_SIZE
export const MENU_PRIMARY_BUTTON_SIZE = 56

/** While New chat's choices are open, the bar's buttons cancel or start that chat. */
export type MenuBarChoosing = Readonly<{
  canStart: boolean
  starting: boolean
  onStart: () => void
  onCancel: () => void
}>

/** The sidebar button: back to the chat the menu came from. */
export type HomeMenuPanelButton = Readonly<{ accessibilityLabel: string; onPress: () => void }>

export type MenuBarActions = Readonly<{
  onOpenSettings: () => void
  /** Absent until something can start a chat. */
  onNewChat?: () => void
  choosing?: MenuBarChoosing | null
  panel?: HomeMenuPanelButton | null
  /** Absent until there is something to search. */
  onSearch?: () => void
}>

/**
 * The menu's foot, as in the Claude app: the sidebar button, Settings and Search at the left and the
 * dark New chat button at the right, so the menu needs no title bar. While choosing, Settings and
 * New chat become Cancel and Start chat in the same places.
 */
export function MobileHomeMenuBar(
  props: MenuBarActions & {
    bottomInset: number
    onHeightChange: (height: number) => void
  }
) {
  const styles = useThemedStyles(stylesSheet)
  const { isWideLayout, contentMaxWidth } = useResponsiveLayout()
  const { panel, quiet, search, primary } = useMenuBarButtons(props)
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
      <View style={styles.lead}>
        {panel}
        {quiet}
        {search}
      </View>
      {primary}
    </View>
  )
}

/** The bar's sidebar, Settings (or Cancel), Search and New chat (or Start chat) buttons, for a bar or a side column. */
export function useMenuBarButtons(props: MenuBarActions): {
  panel: ReactElement | null
  quiet: ReactElement
  search: ReactElement | null
  primary: ReactElement | null
} {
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
  return {
    // While New chat's choices show, the bar only cancels or starts.
    panel:
      props.panel && !choosing ? (
        <MenuRoundButton
          label={props.panel.accessibilityLabel}
          icon={PanelLeft}
          onPress={props.panel.onPress}
        />
      ) : null,
    search:
      props.onSearch && !choosing ? (
        <MenuRoundButton
          label={t('home.menu.search', 'Search')}
          icon={Search}
          onPress={props.onSearch}
        />
      ) : null,
    quiet: (
      <MenuRoundButton
        label={quiet.label}
        icon={QuietIcon}
        onPress={quiet.onPress}
        // A chat already starting can't be cancelled; it opens once it lands.
        disabled={choosing?.starting === true}
      />
    ),
    primary:
      primary && PrimaryIcon ? (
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
      ) : null
  }
}

/** The bar's quiet round button: Settings or Cancel there, and the side column's others. */
export function MenuRoundButton(props: {
  label: string
  icon: LucideIcon
  onPress: () => void
  disabled?: boolean
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const reduceMotion = useReduceMotion()
  const Icon = props.icon
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: props.disabled === true }}
      onPress={props.onPress}
      disabled={props.disabled}
      hitSlop={4}
      style={({ pressed }) => [
        styles.quiet,
        pressFeedbackStyle('button', pressed, { fill: colors.translucentFill, reduceMotion }),
        // After the press feedback, whose resting opacity would undo the dimming.
        props.disabled && styles.primaryDisabled
      ]}
    >
      <Icon size={20} color={colors.textPrimary} />
    </Pressable>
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
  lead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  quiet: {
    width: MENU_QUIET_BUTTON_SIZE,
    height: MENU_QUIET_BUTTON_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.floatingCardBorder,
    backgroundColor: colors.sheetGroup
  },
  primary: {
    width: MENU_PRIMARY_BUTTON_SIZE,
    height: MENU_PRIMARY_BUTTON_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.createActionFill
  },
  primaryDisabled: { opacity: feedback.disabledOpacity }
}))
