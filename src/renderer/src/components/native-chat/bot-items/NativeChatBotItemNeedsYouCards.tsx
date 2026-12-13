// Under a chat note that moved items to Needs you: each item's live question card, answered right in
// the chat. The item is the note's owner's (a bot's chat can note another bot's item), else the chat's.
import { useAppStore } from '@/store'
import { useBots } from '@/lib/bot-catalog'
import { useBotForWorkspace } from '@/components/bots/bot-workspace'
import { BotItemNeedsYouCard } from '@/components/bots/items/BotItemNeedsYouCard'
import type { BotItemNoteView } from '../../../../../shared/bots/bot-item-note'
import {
  botItemNoteCanAsk,
  botItemNoteNeedsYouUids
} from '../../../../../shared/bots/bot-item-needs-you-card'
import { useNativeChatVisualOwner } from '../media/visuals/native-chat-visual-owner'

export function NativeChatBotItemNeedsYouCards({
  note
}: {
  note: BotItemNoteView
}): React.JSX.Element | null {
  const uids = botItemNoteCanAsk(note.noteId) ? botItemNoteNeedsYouUids(note) : []
  return uids.length > 0 ? <Cards note={note} uids={uids} /> : null
}

function Cards({
  note,
  uids
}: {
  note: BotItemNoteView
  uids: string[]
}): React.JSX.Element | null {
  const owner = useNativeChatVisualOwner()
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const chatBot = useBotForWorkspace(owner?.worktreeId ?? activeWorktreeId)
  const bots = useBots()
  const itemOwner = note.owner?.botId
  const bot =
    chatBot && itemOwner && itemOwner !== chatBot.id
      ? (bots.find((each) => each.id === itemOwner && each.hostId === chatBot.hostId) ?? null)
      : chatBot
  if (!bot) {
    return null
  }
  return (
    <>
      {uids.map((uid) => (
        <BotItemNeedsYouCard key={uid} bot={bot} uid={uid} noteId={note.noteId} place="chat" />
      ))}
    </>
  )
}
