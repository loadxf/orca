import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { ChevronDown } from 'lucide-react-native'
import { DisclosureChevron } from './DisclosureChevron'
import { MiddleClippedText } from './MiddleClippedText'
import { LIST_ROW_PADDING } from './ListRow'
import { radii } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { sectionHeaderStylesSheet } from './section-header-styles'

export {
  LIST_FACE_INSET,
  LIST_FACE_SLOT,
  LIST_LEADING_INSET,
  LIST_LEADING_SLOT,
  LIST_ROW_PADDING,
  ListRow
} from './ListRow'

type ListGroupProps = {
  children: ReactNode
  separatorInset?: number
  style?: StyleProp<ViewStyle>
}

/** Rows on one rounded surface with hairlines between them; the group draws the separators, never the rows. */
export function ListGroup({ children, separatorInset = LIST_ROW_PADDING, style }: ListGroupProps) {
  const styles = useThemedStyles(stylesSheet)
  const rows = Children.toArray(children).filter(isValidElement)
  return (
    <View style={[styles.group, style]}>
      {rows.map((row, index) => (
        <Fragment key={String(row.key)}>
          {index > 0 ? <View style={[styles.separator, { marginLeft: separatorInset }]} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  group: {
    borderRadius: radii.surface,
    backgroundColor: colors.sheetGroup,
    overflow: 'hidden'
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.separator
  }
}))

// Kept beside ListGroup: as its own module it costs the page bundle a shared chunk under the asset ceiling.
type SectionHeaderProps = {
  title: string
  /** How many rows the section holds, drawn right after the title: "acme-web 4". */
  count?: number
  /** What a screen reader says for the header; the title by default. */
  accessibilityLabel?: string
  /** A small mark before the title, e.g. the agent a section belongs to. */
  icon?: ReactNode
  /** Right-aligned words inside the header, e.g. "Optional"; read as part of it. */
  trailing?: ReactNode
  /** A control at the header's end, e.g. a + button: its own screen-reader stop, outside the toggle. */
  action?: ReactNode
  /** Makes the header a disclosure button whose chevron turns with the state. */
  expanded?: boolean
  onToggle?: () => void
  /** Less space above, for the first section under a header. */
  first?: boolean
  /** Cut a long title in the middle, for a path whose end is the part that differs. */
  clipMiddle?: boolean
  /** Extra room before the title, e.g. a nested group's indent; inside the toggle, so it taps too. */
  inset?: number
}

/** A section's label above a ListGroup: 13 pt in sentence case, lined up with the row text. */
export function SectionHeader({
  title,
  count,
  accessibilityLabel,
  icon,
  trailing,
  action,
  expanded,
  onToggle,
  first = false,
  clipMiddle = false,
  inset = 0
}: SectionHeaderProps) {
  const colors = useMobileColors()
  const sectionHeaderStyles = useThemedStyles(sectionHeaderStylesSheet)
  const label = (
    <>
      {icon}
      {clipMiddle ? (
        <MiddleClippedText style={sectionHeaderStyles.title}>{title}</MiddleClippedText>
      ) : (
        <Text style={sectionHeaderStyles.title} numberOfLines={1}>
          {title}
        </Text>
      )}
      {count !== undefined ? <Text style={sectionHeaderStyles.count}>{count}</Text> : null}
      <View style={sectionHeaderStyles.spacer} />
      {typeof trailing === 'string' ? (
        <Text style={sectionHeaderStyles.title}>{trailing}</Text>
      ) : (
        trailing
      )}
    </>
  )
  if (onToggle === undefined) {
    return (
      <View
        style={[
          sectionHeaderStyles.header,
          first && sectionHeaderStyles.first,
          inset > 0 && { paddingLeft: LIST_ROW_PADDING + inset }
        ]}
      >
        <View
          style={sectionHeaderStyles.label}
          accessible={accessibilityLabel !== undefined}
          accessibilityRole={accessibilityLabel !== undefined ? 'header' : undefined}
          accessibilityLabel={accessibilityLabel}
        >
          {label}
        </View>
        {action}
      </View>
    )
  }
  const chevron = (
    <DisclosureChevron expanded={expanded === true} collapsedDeg={-90} expandedDeg={0}>
      <ChevronDown size={15} color={colors.textMuted} strokeWidth={2.2} />
    </DisclosureChevron>
  )
  const band = [sectionHeaderStyles.toggleBand, first && sectionHeaderStyles.first]
  const toggleLabel = accessibilityLabel ?? title
  if (!action) {
    // The whole header, edge to edge and 44 pt tall, is one button; the chevron only shows its state.
    return (
      <View style={[sectionHeaderStyles.header, sectionHeaderStyles.toggleRow]}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={toggleLabel}
          accessibilityState={{ expanded: expanded === true }}
          style={({ pressed }) => [
            sectionHeaderStyles.label,
            ...band,
            sectionHeaderStyles.toggleWhole,
            inset > 0 && { paddingLeft: LIST_ROW_PADDING + inset },
            pressed && sectionHeaderStyles.pressed
          ]}
        >
          {label}
          {chevron}
        </Pressable>
      </View>
    )
  }
  // With an action, toggle, action and chevron are siblings so a screen reader reaches the action;
  // the toggle and chevron still reach the header's edges, so only the action's own target is not the fold.
  return (
    <View style={[sectionHeaderStyles.header, sectionHeaderStyles.toggleRow]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={toggleLabel}
        accessibilityState={{ expanded: expanded === true }}
        style={({ pressed }) => [
          sectionHeaderStyles.label,
          ...band,
          sectionHeaderStyles.toggleStart,
          inset > 0 && { paddingLeft: LIST_ROW_PADDING + inset },
          pressed && sectionHeaderStyles.pressed
        ]}
      >
        {label}
      </Pressable>
      {/* Above the chevron's target, so an action pulled toward it (Bots' +) keeps its own taps. */}
      <View style={[...band, sectionHeaderStyles.actionBand]}>{action}</View>
      <Pressable
        onPress={onToggle}
        // The toggle before it is the one stop for readers and the keyboard; on web this one emits no tab stop.
        accessible={false}
        focusable={false}
        tabIndex={-1}
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={({ pressed }) => [
          ...band,
          sectionHeaderStyles.toggleEnd,
          pressed && sectionHeaderStyles.pressed
        ]}
      >
        {chevron}
      </Pressable>
    </View>
  )
}
