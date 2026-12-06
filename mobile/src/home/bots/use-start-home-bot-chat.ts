import { useCallback } from 'react'
import { chatPaneKey } from '../../../../src/shared/agent-session/view/chat-pane-address'
import type { BotAgent } from '../../../../src/shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import { botHomeWorktreeId } from '../../bots/host-bots-read'
import { botPlaceClient } from '../../bots/use-open-bot-home'
import { useStartBotChat } from '../../bots/use-start-bot-chat'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import type { MobileHomeData } from '../use-mobile-home-data'
import type { HomeBotRow } from './home-bot-rows'

export type StartableBot = Extract<HomeBotRow, { kind: 'bot' }>

/** Home's start of a new chat with a bot, opened in place of its computer's list; only a computer
 *  connected now can start one. */
export function useStartHomeBotChat(
  data: Pick<MobileHomeData, 'allClients' | 'hostStates'>,
  /** Home's page now: a start still waiting when the owner moves to another page opens nothing. */
  page?: string | null
): (row: StartableBot, options?: { agent?: BotAgent; onStarted?: () => void }) => Promise<boolean> {
  const start = useStartBotChat(page)
  const openMobileSession = useOpenMobileSession()
  const { allClients, hostStates } = data
  return useCallback(
    (row, { agent, onStarted } = {}) => {
      const paired =
        hostStates[row.pairedHostId] === 'connected'
          ? allClients.find((entry) => entry.hostId === row.pairedHostId)?.client
          : undefined
      return start({
        key: row.key,
        client: paired ? botPlaceClient(paired, row) : null,
        hostLabel: row.hostLabel,
        botId: row.bot.id,
        agent,
        onStarted,
        open: (sessionId) =>
          openMobileSession({
            hostId: row.pairedHostId,
            worktreeId: botHomeWorktreeId(row.bot),
            name: row.bot.name,
            paneKey: chatPaneKey(sessionId),
            standalone: true,
            ...(row.executionHost === LOCAL_EXECUTION_HOST_ID
              ? {}
              : { executionHost: row.executionHost })
          })
      })
    },
    [allClients, hostStates, openMobileSession, start]
  )
}
