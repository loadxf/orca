// Under a chat note that moved items to Needs you, as on the desktop: each item's live question card,
// answered right in the chat (bots/items/MobileBotItemNeedsYouAnswers). The card reads the item, back
// to its move and ask, and shows only while the note holds the newest move to Needs you; a note whose
// move is past settles, so old history reads each item once.
import { useContext, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  botItemLatestNeedsYouMove,
  botItemNoteCanAsk,
  botItemNoteHoldsLatestAsk,
  botItemNoteNeedsYou
} from '../../../../../../src/shared/bots/bot-item-needs-you-card'
import type { BotItemNoteView } from '../../../../../../src/shared/bots/bot-item-note'
import { parseBotItemEventId } from '../../../../../../src/shared/bots/bot-items'
import {
  BotItemAnswerContext,
  BotItemOpenContext,
  type BotItemAnswerHost
} from '../../../../bots/bot-item-open'
import { botItemAskCardKey } from '../../../../bots/items/bot-item-ask-card-drafts'
import { MobileBotItemNeedsYouAnswers } from '../../../../bots/items/MobileBotItemNeedsYouAnswers'
import { usePhoneBotItemView } from '../../../../bots/items/use-phone-bot-item-view'
import { spacing } from '../../../../theme/mobile-theme'

// Chat notes read once and found past: their move was answered, replaced or closed, and never waits again.
const settledNotes = new Set<string>()

export function MobileNativeChatBotItemNeedsYouCards({
  note
}: {
  note: Pick<BotItemNoteView, 'noteId' | 'entries' | 'owner'>
}): React.JSX.Element | null {
  const host = useContext(BotItemAnswerContext)
  const moves = botItemNoteCanAsk(note.noteId) ? botItemNoteNeedsYou(note) : []
  // The chat's bot only: another bot's item (a note in a group room) is answered on its own page.
  const owner = note.owner?.botId
  if (!host || moves.length === 0 || (owner && owner !== host.bot.id)) {
    return null
  }
  return (
    <>
      {moves.map(({ uid, moveId }) => (
        <NoteCard key={uid} host={host} uid={uid} noteId={note.noteId} moveId={moveId} />
      ))}
    </>
  )
}

type CardProps = { host: BotItemAnswerHost; uid: string; noteId: string; moveId?: string }

function NoteCard(props: CardProps): React.JSX.Element | null {
  const key = `${props.host.hostKey}\0${props.host.bot.id}\0${props.uid}\0${props.noteId}`
  const [settled, setSettled] = useState(() => settledNotes.has(key))
  if (settled) {
    return null
  }
  return (
    <LiveCard
      {...props}
      settle={() => {
        settledNotes.add(key)
        setSettled(true)
      }}
    />
  )
}

/** The event number a note's move is at least: what a read must reach to tell whether it still waits. */
function notedAt(noteId: string, moveId: string | undefined): number {
  return (moveId ? parseBotItemEventId(moveId) : null) ?? Number(noteId.slice(1))
}

function LiveCard({
  host,
  uid,
  noteId,
  moveId,
  settle
}: CardProps & { settle: () => void }): React.JSX.Element | null {
  const open = useContext(BotItemOpenContext)
  const view = usePhoneBotItemView({ client: host.client, uid, reads: host.reads })
  const { item, events, hasEarlier, loadEarlier } = view
  const move = botItemLatestNeedsYouMove(events)
  // Busy items bury the move under newer Activity: read back to it (the view reads back to the ask).
  const readBack = item?.status === 'needs_you' && !move && hasEarlier
  const earliest = events[0]?.id
  useEffect(() => {
    if (readBack) {
      loadEarlier()
    }
  }, [readBack, earliest, loadEarlier])
  const holds = botItemNoteHoldsLatestAsk(noteId, events, moveId)
  // A read from after the note's move that shows it past: answered, replaced, closed or gone.
  const past =
    view.notFound ||
    (item !== null &&
      (parseBotItemEventId(item.lastEventId) ?? 0) >= notedAt(noteId, moveId) &&
      (item.status !== 'needs_you' || (!holds && (move !== null || !hasEarlier))))
  useEffect(() => {
    if (past) {
      settle()
    }
  }, [past, settle])
  if (!item || item.status !== 'needs_you' || !holds) {
    return null
  }
  return (
    <View style={styles.card}>
      <MobileBotItemNeedsYouAnswers
        client={host.client}
        itemKey={botItemAskCardKey(host.hostKey, host.bot.id, uid)}
        hostId={host.hostId}
        hostName={host.hostName}
        botName={host.bot.name}
        item={item}
        events={events}
        disabled={!host.online || view.failed}
        showToast={host.showToast}
        refresh={view.retry}
        onOpen={() => open?.(uid)}
      />
    </View>
  )
}

const styles = StyleSheet.create({ card: { paddingTop: spacing.xs } })
