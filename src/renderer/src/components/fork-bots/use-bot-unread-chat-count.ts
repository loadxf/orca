import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { createBotHostPerBotRead } from '@/lib/bot-host-per-bot-read'
import type { BotRef } from '@/lib/bot-hosts'
import { BOT_CHATS_OWN_MAX_IDS } from '../../../../shared/rpc-contract/bots-params'

const samePanes = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((pane, index) => pane === b[index])

// Every chat's pane per bot, read once per host and again for the bots a chat change names.
const chatPanes = createBotHostPerBotRead<readonly string[], { panes: Record<string, string[]> }>({
  method: 'fork.bots.chatPanes',
  kinds: ['chats', 'threads', 'bot'],
  pick: (answer) => answer.panes,
  same: samePanes,
  scoped: { maxIds: BOT_CHATS_OWN_MAX_IDS }
})

const NO_PANES: readonly string[] = []

/** How many of the bot's chats are unread, read as the bot's chat rows read it: the chat's turn ended
 *  after this window last acknowledged its pane. 0 until the panes are read. */
export function useBotUnreadChatCount(bot: BotRef | null): number {
  const panes = chatPanes.useValue(bot) ?? NO_PANES
  const unread = useAppStore(
    useShallow((s) =>
      panes.map((pane) => {
        const entry = s.agentStatusByPaneKey.get(pane)
        return (
          entry?.state === 'done' &&
          (s.acknowledgedAgentsByPaneKey[pane] ?? 0) < entry.stateStartedAt
        )
      })
    )
  )
  return unread.filter(Boolean).length
}
