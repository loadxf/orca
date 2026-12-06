import { useMemo } from 'react'
import { View } from 'react-native'
import { layout, spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { homeListStylesSheet } from '../home-list-styles'
import { MobileHomeSectionHeading } from '../MobileHomeSectionHeading'
import type { HomeBotRow } from './home-bot-rows'
import { homeBotRowsByComputer, MobileHomeBotRows } from './MobileHomeBotRow'

type ComputerRows = { placeKey: string; label: string; rows: HomeBotRow[] }

/**
 * The assistant, when it leads a list of more than one bot (the row the Bots page keeps frozen), and
 * the other rows by computer; `frozenComputer` is the assistant's computer with all its rows.
 */
export function useFrozenAssistantList(rows: readonly HomeBotRow[]): {
  frozen: HomeBotRow | null
  computers: ComputerRows[]
  frozenComputer: ComputerRows | null
} {
  return useMemo(() => {
    const first = rows[0]
    const frozen = first?.assistant === true && rows.length > 1 ? first : null
    return {
      frozen,
      computers: homeBotRowsByComputer(frozen ? rows.slice(1) : rows),
      frozenComputer: frozen ? (homeBotRowsByComputer(rows)[0] ?? null) : null
    }
  }, [rows])
}

/**
 * The assistant's row at the top of the Bots page, which stays put while the other bots scroll
 * under it. It is the top of the list's card, ruled off from the bots below, on the page's own
 * ground so nothing shows through around it.
 */
export function MobileHomeFrozenAssistant(props: {
  row: HomeBotRow
  /** Its computer's name, when the page lists more than one. */
  heading: { title: string; count: number } | null
  /** Its card carries on below with the other bots; false when the next rows are another computer's. */
  continued: boolean
  onOpen: (row: HomeBotRow) => void
  /** A bot's long press: its options. */
  onOptions?: (row: HomeBotRow) => void
}) {
  const styles = useThemedStyles(stylesSheet)
  const list = useThemedStyles(homeListStylesSheet)
  return (
    <View style={[styles.frozen, !props.heading && styles.frozenAlone]}>
      {props.heading ? (
        <MobileHomeSectionHeading title={props.heading.title} count={props.heading.count} first />
      ) : null}
      <View style={[list.group, props.continued && styles.cardTop]}>
        <MobileHomeBotRows
          rows={[props.row]}
          grouped
          onOpen={props.onOpen}
          onOptions={props.onOptions}
        />
        {props.continued ? <View style={styles.rule} /> : null}
      </View>
    </View>
  )
}

/**
 * The Bots page's cards: one card, or one per computer under its name. Under a frozen assistant
 * (`frozenPlaceKey` set), its computer's card carries on from the assistant's, with no name of its own.
 */
export function MobileHomeBotGroups(props: {
  rows: readonly HomeBotRow[]
  computers: readonly ComputerRows[] | null
  /** The frozen assistant's computer, or null for a single list; undefined with no frozen row. */
  frozenPlaceKey?: string | null
  onOpen: (row: HomeBotRow) => void
  /** A bot's long press: its options. */
  onOptions?: (row: HomeBotRow) => void
}) {
  const styles = useThemedStyles(stylesSheet)
  const list = useThemedStyles(homeListStylesSheet)
  const frozen = props.frozenPlaceKey !== undefined
  if (!props.computers) {
    return props.rows.length > 0 ? (
      <View style={[list.group, frozen ? styles.cardRest : styles.onlyGroup]}>
        <MobileHomeBotRows
          rows={props.rows}
          grouped
          onOpen={props.onOpen}
          onOptions={props.onOptions}
        />
      </View>
    ) : null
  }
  return props.computers.map((computer, index) => {
    const continues = index === 0 && frozen && computer.placeKey === props.frozenPlaceKey
    return (
      <View key={computer.placeKey}>
        {continues ? null : (
          <MobileHomeSectionHeading
            title={computer.label}
            count={computer.rows.length}
            first={index === 0 && !frozen}
          />
        )}
        <View style={[list.group, continues && styles.cardRest]}>
          <MobileHomeBotRows
            rows={computer.rows}
            grouped
            onOpen={props.onOpen}
            onOptions={props.onOptions}
          />
        </View>
      </View>
    )
  })
}

const stylesSheet = themedStyleSheet((colors) => ({
  onlyGroup: { marginTop: spacing.sm },
  cardRest: { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  frozen: { paddingHorizontal: layout.screenInset, backgroundColor: colors.groupedPage },
  frozenAlone: { paddingTop: spacing.sm },
  cardTop: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  // The same full-width rule that sets the assistant apart from the other bots in one card.
  rule: {
    position: 'absolute',
    bottom: 0,
    right: spacing.lg,
    left: spacing.lg,
    height: 1,
    backgroundColor: colors.separator
  }
}))
