import { memo, useMemo } from 'react'
import { botHomeWorktreeId } from '../../bots/host-bots-read'
import { mobileBotRowLimitText } from '../../bots/mobile-bot-row-line'
import { useMobileBotUsageLimitStop } from '../../bots/use-mobile-bot-usage-limit-stop'
import { useSharedNowSnapshot } from '../../hooks/use-now'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import { mobileBotAvatarSource } from '../../bots/host-bot-row-facts'
import { MobileBotFaceStack } from '../../bots/MobileBotFaceStack'
import { MobileBotRowView } from '../../bots/MobileBotHomeRow'
import {
  MobileBotNeedsYouCount,
  MobileBotRowAvatar,
  MobileBotRowStatus
} from '../../bots/MobileBotRowBadges'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { HomeBotRow } from './home-bot-rows'
import { MobileChatConditionBadge } from '../../fork-bots/MobileChatConditionBadge'
import { MobileUnreadCountBubble } from '../../fork-bots/MobileUnreadCountBubble'
import { useHostBotsEntry, useNewestListedBot } from '../../bots/host-bot-store'
import type { PhoneBot } from '../../bots/host-bots-operations'
import type { BotRowStatus } from '../../../../src/shared/bots/bot-row-status'

const keepNow = (now: number): number => now
const noClock = (): number => 0

/** A bot or room on Home: the computer's Bots row. */
export const MobileHomeBotRow = memo(function MobileHomeBotRow(props: {
  row: HomeBotRow
  divider: boolean
  /** It follows the assistant, so a full-width line sets the assistant apart. */
  fullDivider?: boolean
  /** It sits on Feed's grouped panel, which its status ring matches. */
  grouped?: boolean
  /** Another row in its list has the same name on another computer, so its line names its own. */
  nameComputer?: boolean
  onOpen: (row: HomeBotRow) => void
  /** Its long-press options; a room has none here. */
  onOptions?: (row: HomeBotRow) => void
}) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const intlLocale = intlLocaleFor(useMobileUiLocale())
  const { row } = props
  const surface = props.grouped ? colors.sheetGroup : undefined
  // A kept row (no dot) isn't live, and a server's sessions aren't on its paired computer's feed.
  const live =
    row.kind === 'bot' && row.dot !== null && row.executionHost === LOCAL_EXECUTION_HOST_ID
  // Only a live row's stop can end, so only it redraws on the clock.
  const now = useSharedNowSnapshot(60_000, live ? keepNow : noClock)
  const homeId = row.kind === 'bot' ? botHomeWorktreeId(row.bot) : null
  const workspaceIds = useMemo(() => (homeId ? [homeId] : []), [homeId])
  const stop = useMobileBotUsageLimitStop(live ? row.pairedHostId : null, workspaceIds, now)
  const limitText =
    row.kind === 'bot'
      ? mobileBotRowLimitText(
          stop,
          row.line,
          { dot: row.dot, chatSessionId: row.bot.chatSessionId },
          now,
          t,
          intlLocale
        )
      : null
  return (
    <MobileBotRowView
      avatar={
        row.kind === 'bot' ? (
          <ListedBotRowAvatar
            hostKey={row.computerKey}
            bot={row.bot}
            dot={row.dot}
            stopped={limitText !== null}
            surface={surface}
          />
        ) : (
          <>
            <ListedGroupFaces hostKey={row.computerKey} faces={row.faces} ringColor={surface} />
            <MobileBotRowStatus dot={row.dot} surface={surface} />
          </>
        )
      }
      title={row.title}
      assistant={row.assistant === true}
      unread={row.unread}
      preview={
        props.nameComputer
          ? [row.hostLabel, limitText ?? row.preview].filter(Boolean).join(' · ')
          : (limitText ?? row.preview)
      }
      asking={limitText === null && row.kind === 'bot' && row.asking}
      age={row.age}
      dimmed={row.offline === true || (row.kind === 'bot' && row.bot.paused)}
      divider={props.divider}
      fullDivider={props.fullDivider}
      onPress={() => props.onOpen(row)}
      onLongPress={props.onOptions && row.kind === 'bot' ? () => props.onOptions?.(row) : undefined}
      titleTrailing={
        <>
          <MobileUnreadCountBubble count={row.unreadChats ?? 0} />
          {row.needsYou > 0 ? <MobileBotNeedsYouCount count={row.needsYou} /> : null}
          <MobileChatConditionBadge condition={row.condition} />
        </>
      }
    />
  )
})

// Home's answer is read on its own notices; the picture follows the newest read or edit, as Settings does.
function ListedBotRowAvatar(props: {
  hostKey: string
  bot: PhoneBot
  dot: BotRowStatus | null
  stopped: boolean
  surface?: string
}) {
  return (
    <MobileBotRowAvatar
      avatar={mobileBotAvatarSource(useNewestListedBot(props.hostKey, props.bot))}
      dot={props.dot}
      stopped={props.stopped}
      surface={props.surface}
    />
  )
}

// A room's members drawn as their newest records on its computer, as its bots' rows are.
function ListedGroupFaces(props: {
  hostKey: string
  faces: Extract<HomeBotRow, { kind: 'group' }>['faces']
  ringColor?: string
}) {
  const listed = useHostBotsEntry(props.hostKey)?.bots
  const faces = useMemo(
    () =>
      props.faces.map((face) => {
        const bot = listed?.find((candidate) => candidate.id === face.id)
        return bot ? { ...face, avatar: mobileBotAvatarSource(bot) } : face
      }),
    [listed, props.faces]
  )
  return <MobileBotFaceStack faces={faces} ringColor={props.ringColor} />
}

/** Home's bot rows, kept from redrawing while their list is unchanged. */
export const MobileHomeBotRows = memo(function MobileHomeBotRows(props: {
  rows: readonly HomeBotRow[]
  grouped?: boolean
  /** Keys of the rows whose line names their computer. */
  nameComputer?: ReadonlySet<string>
  onOpen: (row: HomeBotRow) => void
  /** A bot's long press: its options, from the sheet its page holds. */
  onOptions?: (row: HomeBotRow) => void
}) {
  return props.rows.map((row, index) => (
    <MobileHomeBotRow
      key={row.key}
      row={row}
      divider={index > 0}
      fullDivider={props.rows[index - 1]?.assistant === true}
      grouped={props.grouped}
      nameComputer={props.nameComputer?.has(row.key)}
      onOpen={props.onOpen}
      onOptions={props.onOptions}
    />
  ))
})

/** More than one computer's rows: stops at the second computer it meets. */
export function spansComputers(rows: readonly HomeBotRow[]): boolean {
  const first = rows[0]?.placeKey
  return rows.some((row) => row.placeKey !== first)
}

/** The rows' computers, in the order their first rows come. */
export function homeBotRowsByComputer(
  rows: readonly HomeBotRow[]
): { placeKey: string; label: string; rows: HomeBotRow[] }[] {
  const byPlace = new Map<string, { placeKey: string; label: string; rows: HomeBotRow[] }>()
  for (const row of rows) {
    const place = byPlace.get(row.placeKey)
    if (place) {
      place.rows.push(row)
    } else {
      byPlace.set(row.placeKey, { placeKey: row.placeKey, label: row.hostLabel, rows: [row] })
    }
  }
  return [...byPlace.values()]
}
