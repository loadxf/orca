import { useRef, type ReactNode } from 'react'
import { Pressable, Text, View, type HostInstance } from 'react-native'
import { MotionView } from '../../components/motion/css-transition'
import { X } from 'lucide-react-native'
import { pressFeedbackStyle } from '../../components/controls/press-feedback'
import { TailClippedText } from '../../components/list/TailClippedText'
import { AgentStateDot } from '../../agents/presentation/AgentStateDot'
import { isLiveThreadState, ThreadUnreadDot } from '../../agents/presentation/ThreadLeadingMark'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { dense, denseRow } from '../../theme/mobile-density-scale'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { isPathTitle, type MobileSessionTabRow } from './mobile-session-tab-rows'

/** A sidebar row: tap to go there; × (when given) closes it. The open tab keeps the pressed fill. */
export function SidebarRow({
  accessibilityLabel,
  current = false,
  pane = false,
  closeLabel,
  onPress,
  onLongPress,
  longPressLabel,
  onClose,
  onCurrentLayout,
  children
}: {
  accessibilityLabel: string
  current?: boolean
  /** A split's pane, indented under its tab. */
  pane?: boolean
  closeLabel?: string
  onPress: () => void
  /** A row's own menu, such as a done chat's Finalize Chat. */
  onLongPress?: () => void
  /** What a screen reader offers for the long-press. */
  longPressLabel?: string
  onClose?: () => void
  /** Told where the current row is once it has laid out, so the list can show it. */
  onCurrentLayout?: (row: HostInstance) => void
  children: ReactNode
}) {
  const colors = useMobileColors()
  const reduceMotion = useReduceMotion()
  const sidebarRowStyles = useThemedStyles(sidebarRowStylesSheet)
  const rowRef = useRef<HostInstance>(null)
  return (
    <Pressable
      ref={rowRef}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: current }}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityActions={
        onLongPress && longPressLabel ? [{ name: 'longpress', label: longPressLabel }] : undefined
      }
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'longpress') {
          onLongPress?.()
        }
      }}
      onLayout={
        current && onCurrentLayout
          ? () => {
              if (rowRef.current) {
                onCurrentLayout(rowRef.current)
              }
            }
          : undefined
      }
    >
      {({ pressed }) => (
        <MotionView
          style={[
            sidebarRowStyles.row,
            pane && sidebarRowStyles.paneRow,
            pressFeedbackStyle('row', pressed || current, {
              fill: colors.translucentFill,
              reduceMotion
            })
          ]}
        >
          {children}
          {onClose ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              style={({ pressed: closePressed }) => [
                sidebarRowStyles.close,
                closePressed && sidebarRowStyles.closePressed
              ]}
              onPress={(event) => {
                event.stopPropagation()
                onClose()
              }}
            >
              <X size={13} color={colors.textMuted} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </MotionView>
      )}
    </Pressable>
  )
}

/** The tab's mark with its agent's live state on the corner, ringed in the sidebar's ground; a
 *  settled one shows a green dot there only while unread, as the lists do. */
export function SidebarRowMark({
  mark,
  state,
  unread = false
}: {
  mark: ReactNode
  state: MobileSessionTabRow['dotState']
  unread?: boolean
}) {
  const sidebarRowStyles = useThemedStyles(sidebarRowStylesSheet)
  const badge = isLiveThreadState(state) ? (
    <AgentStateDot state={state} decorative />
  ) : unread ? (
    <ThreadUnreadDot />
  ) : null
  return (
    <View style={sidebarRowStyles.mark}>
      {mark}
      {badge ? <View style={sidebarRowStyles.markBadge}>{badge}</View> : null}
    </View>
  )
}

/** A row's right side, as the lists draw it: Finish once a chat is done, then its state. */
export function SidebarRowTrailing({ children }: { children: ReactNode }) {
  const sidebarRowStyles = useThemedStyles(sidebarRowStylesSheet)
  return <View style={sidebarRowStyles.trailing}>{children}</View>
}

/** The title, bold while unread, and an optional second line (what a waiting agent asks). */
export function SidebarRowText({
  title,
  unread,
  children
}: {
  title: ReactNode
  unread: boolean
  children?: ReactNode
}) {
  const sidebarRowStyles = useThemedStyles(sidebarRowStylesSheet)
  const titleStyle = [sidebarRowStyles.title, unread && sidebarRowStyles.titleUnread]
  return (
    <View style={sidebarRowStyles.text}>
      {typeof title === 'string' && isPathTitle(title) ? (
        <TailClippedText style={titleStyle}>{title}</TailClippedText>
      ) : (
        <Text style={titleStyle} numberOfLines={1}>
          {title}
        </Text>
      )}
      {children}
    </View>
  )
}

/** A waiting agent's ask: the state word in the needs-you colour, then what it wants. */
export function SidebarRowAsk({
  row
}: {
  row: Pick<MobileSessionTabRow, 'stateWord' | 'content' | 'dotState'>
}) {
  const sidebarRowStyles = useThemedStyles(sidebarRowStylesSheet)
  const t = useMobileTranslation()
  if (!row.stateWord && !row.content) {
    return null
  }
  return (
    <Text style={sidebarRowStyles.detail} numberOfLines={1}>
      <Text style={row.dotState === 'failed' ? sidebarRowStyles.failed : sidebarRowStyles.ask}>
        {row.stateWord || t('session.sidebar.needsYou', 'Needs you')}
      </Text>
      {row.content ? ` ${row.content}` : ''}
    </Text>
  )
}

/** A section's label, the list's 13 pt label lined up with the rows' marks, with its count. */
export function SidebarLabel({ title, count }: { title: string; count?: number }) {
  const sidebarRowStyles = useThemedStyles(sidebarRowStylesSheet)
  return (
    <View style={sidebarRowStyles.label}>
      <Text style={sidebarRowStyles.labelText} numberOfLines={1}>
        {title}
      </Text>
      {count ? <Text style={sidebarRowStyles.labelText}>{count}</Text> : null}
    </View>
  )
}

const ROW_RADIUS = radii.control
export const SIDEBAR_MARK_SIZE = 20

export const sidebarRowStylesSheet = themedStyleSheet((colors, scheme) => {
  const ground = scheme === 'dark' ? colors.bgPanel : colors.bgRaised
  return {
    row: {
      minHeight: denseRow(44),
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingLeft: spacing.md,
      // 44 pt for one line, 58 with an ask under it, as the mock's rows.
      paddingVertical: dense(10),
      borderRadius: ROW_RADIUS
    },
    // Indented under its tab's mark, so the corner arrow points into the split.
    paneRow: {
      minHeight: denseRow(40),
      paddingVertical: dense(spacing.xs),
      paddingLeft: spacing.md + SIDEBAR_MARK_SIZE + spacing.md
    },
    // 44 tall; its glyph sits 22 pt from the panel's edge, as the mock's does.
    close: {
      width: 44,
      height: 44,
      marginVertical: -dense(10),
      marginRight: -spacing.xs,
      borderRadius: radii.pill,
      alignItems: 'center',
      justifyContent: 'center'
    },
    closePressed: { backgroundColor: colors.translucentFill },
    mark: {
      width: SIDEBAR_MARK_SIZE,
      height: SIDEBAR_MARK_SIZE,
      alignItems: 'center',
      justifyContent: 'center'
    },
    markBadge: {
      position: 'absolute',
      right: -5,
      bottom: -4,
      padding: 2,
      borderRadius: radii.pill,
      backgroundColor: ground
    },
    // ListGroup's SectionHeader type and spacing.
    label: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.xsm,
      paddingLeft: spacing.md,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xsm
    },
    labelText: { ...type.sectionHeader, color: colors.textSecondary },
    text: { flex: 1, minWidth: 0 },
    trailing: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 0 },
    // rowTitle at the content weight: a tab is a thing in a list, 600 while unread.
    title: { ...type.rowTitle, fontWeight: '500', color: colors.textPrimary },
    titleUnread: { fontWeight: '600' },
    detail: { ...type.rowSubtitle, color: colors.textSecondary },
    ask: { fontWeight: '600', color: colors.agentQuestionText },
    failed: { fontWeight: '600', color: colors.statusRed }
  }
})
