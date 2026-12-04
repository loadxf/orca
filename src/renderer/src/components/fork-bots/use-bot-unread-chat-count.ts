import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { createBotHostPerBotRead } from '@/lib/bot-host-per-bot-read'
import type { BotRef } from '@/lib/bot-hosts'
import { BOT_CHATS_OWN_MAX_IDS } from '../../../../shared/rpc-contract/bots-params'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { BotChatPane } from '../../../../shared/fork-bots/bot-chat-project-types'
import {
  agentVerdictDisplayMark,
  type AgentMainAgentVerdictSource
} from '../../../../shared/agent-status/lifecycle/agent-main-agent-verdict'
import {
  classifyAgentDotCondition,
  type ChatConditionStatus
} from '../../../../shared/fork-bots/chat-condition-status'
import { useBotChatProjectFilings } from './use-bot-chat-projects'

const samePanes = (a: readonly BotChatPane[], b: readonly BotChatPane[]): boolean =>
  a.length === b.length &&
  a.every((chat, index) => chat.chatId === b[index]?.chatId && chat.paneKey === b[index]?.paneKey)

// Every chat and its pane per bot, read once per host and again for the bots a chat change names.
const chatPanes = createBotHostPerBotRead<
  readonly BotChatPane[],
  { panes: Record<string, BotChatPane[]> }
>({
  method: 'bots.fork.chatPanes',
  kinds: ['chats', 'threads', 'bot'],
  pick: (answer) => answer.panes,
  same: samePanes,
  scoped: { maxIds: BOT_CHATS_OWN_MAX_IDS }
})

const NO_PANES: readonly string[] = []

/** Unread as the bot's chat rows read it: the chat's turn ended after this window last acknowledged
 *  its pane. */
function useUnreadPaneCount(panes: readonly string[]): number {
  const unread = useAppStore(
    useShallow((s: AppState) =>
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

/** How many of the bot's chats are unread; 0 until its chats are read. */
export function useBotUnreadChatCount(bot: BotRef | null): number {
  const chats = chatPanes.useValue(bot)
  const panes = useMemo(() => chats?.map((chat) => chat.paneKey) ?? NO_PANES, [chats])
  return useUnreadPaneCount(panes)
}

/** The condition of the bot's chat whose turn changed last, from the same pane reads as its unread
 *  count; null until its chats are read or while none has a status. */
export function useBotLatestChatCondition(bot: BotRef | null): ChatConditionStatus | null {
  const chats = chatPanes.useValue(bot)
  const panes = useMemo(() => chats?.map((chat) => chat.paneKey) ?? NO_PANES, [chats])
  const state = useAppStore((s: AppState) => {
    let latest: AgentMainAgentVerdictSource | null = null
    let latestAt = -1
    for (const pane of panes) {
      const entry = s.agentStatusByPaneKey.get(pane)
      if (entry && entry.stateStartedAt > latestAt) {
        latest = entry
        latestAt = entry.stateStartedAt
      }
    }
    return latest ? (agentVerdictDisplayMark(latest) ?? latest.state) : null
  })
  return classifyAgentDotCondition(state)
}

/** How many chats filed under the project are unread. Filed chats are this computer's bots'. */
export function useProjectUnreadChatCount(projectId: string | null): number {
  const byBot = chatPanes.useHost(LOCAL_EXECUTION_HOST_ID)
  const filings = useBotChatProjectFilings()
  const panes = useMemo(() => {
    if (!projectId || !byBot) {
      return NO_PANES
    }
    return [...filings.values()].flatMap((filing) => {
      if (filing.projectId !== projectId) {
        return []
      }
      const chat = byBot[filing.botId]?.find((entry) => entry.chatId === filing.chatId)
      return chat ? [chat.paneKey] : []
    })
  }, [projectId, byBot, filings])
  return useUnreadPaneCount(panes)
}
