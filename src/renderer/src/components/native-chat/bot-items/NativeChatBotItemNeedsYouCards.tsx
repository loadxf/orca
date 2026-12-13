// Under a chat note that moved items to Needs you: each item's live question card, answered right in
// the chat. The item is the note's owner's (a bot's chat or a group room can note another bot's item),
// else the chat's bot's, on the computer the chat runs on.
import { useAppStore } from '@/store'
import { readBots, useBots } from '@/lib/bot-catalog'
import { botRefKey, ownBotHost } from '@/lib/bot-hosts'
import { getRuntimeTargetHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { findBotByWorkspace } from '@/components/bots/bot-workspace'
import { openBotHomePanelFromSidebar } from '@/components/bots/BotRow'
import { BotItemNeedsYouCard } from '@/components/bots/items/BotItemNeedsYouCard'
import { openBotItem } from '@/components/bots/items/bot-item-open'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItemNoteView } from '../../../../../shared/bots/bot-item-note'
import {
  botItemNoteCanAsk,
  botItemNoteNeedsYou,
  type BotItemNoteNeedsYou
} from '../../../../../shared/bots/bot-item-needs-you-card'
import { useNativeChatVisualOwner } from '../media/visuals/native-chat-visual-owner'

export function NativeChatBotItemNeedsYouCards({
  note
}: {
  note: Pick<BotItemNoteView, 'noteId' | 'entries' | 'owner'>
}): React.JSX.Element | null {
  const moves = botItemNoteCanAsk(note.noteId) ? botItemNoteNeedsYou(note) : []
  return moves.length > 0 ? <Cards note={note} moves={moves} /> : null
}

/** Opens the item in its bot's Items tab: the one on the right when it is the chat's own, else its
 *  bot's home first, as the activity inbox opens another bot's item. */
function openFromChat(bot: Bot, uid: string): void {
  const open = (): void => openBotItem(bot, uid)
  const shown = findBotByWorkspace(readBots(), useAppStore.getState().activeWorktreeId)
  if (shown && botRefKey(shown) === botRefKey(bot)) {
    open()
  } else {
    openBotHomePanelFromSidebar(bot, open)
  }
}

function Cards({
  note,
  moves
}: {
  note: Pick<BotItemNoteView, 'noteId' | 'owner'>
  moves: BotItemNoteNeedsYou[]
}): React.JSX.Element | null {
  const owner = useNativeChatVisualOwner()
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const bots = useBots()
  // Bot ids are random per host, and the same folder can be a bot's home on two hosts.
  const hostId = owner?.target ? getRuntimeTargetHostId(owner.target) : undefined
  const itemOwner = note.owner?.botId
  const bot = itemOwner
    ? (bots.find(
        (each) => each.id === itemOwner && each.hostId === (hostId ?? ownBotHost().hostId)
      ) ?? null)
    : findBotByWorkspace(bots, owner?.worktreeId ?? activeWorktreeId, hostId)
  if (!bot) {
    return null
  }
  return (
    <>
      {moves.map(({ uid, moveId }) => (
        <BotItemNeedsYouCard
          key={uid}
          bot={bot}
          uid={uid}
          noteId={note.noteId}
          moveId={moveId}
          place="chat"
          open={() => openFromChat(bot, uid)}
        />
      ))}
    </>
  )
}
