import { useCallback } from 'react'
import { chatPaneKey } from '../../../../src/shared/agent-session/view/chat-pane-address'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import type { MobileBotRowFacts } from '../../bots/host-bot-row-facts'
import { askBotRowChat } from '../../bots/bot-row-chat'
import { botPlaceClient } from '../../bots/use-open-bot-home'
import { useStartBotChat } from '../../bots/use-start-bot-chat'
import type { Worktree } from '../../worktree/workspace-list/workspace-list-types'
import type { HostScreenController } from '../use-host-screen-controller'

/** A bot's row on its computer's list opens its latest chat, else its Home Chat, as Home's does; its
 *  chats listed under it open themselves. */
export function useHostBotRowChat(
  controller: Pick<HostScreenController, 'client' | 'connState' | 'hostId' | 'state' | 'actions'>
): (item: Worktree, facts: MobileBotRowFacts) => void {
  const start = useStartBotChat()
  const { client, connState, hostId } = controller
  const hostName = controller.state.hostName
  const { openWorktreeSession } = controller.actions
  return useCallback(
    (item, facts) => {
      const executionHost = facts.host?.id ?? LOCAL_EXECUTION_HOST_ID
      void start({
        key: `${executionHost}\nbot:${facts.botId}`,
        client:
          client && hostId && connState === 'connected'
            ? botPlaceClient(client, { pairedHostId: hostId, executionHost })
            : null,
        hostLabel: facts.host?.label ?? hostName ?? '',
        botId: facts.botId,
        ask: (scoped) => askBotRowChat(scoped, facts.botId),
        open: (sessionId) => openWorktreeSession(item, chatPaneKey(sessionId))
      })
    },
    [client, connState, hostId, hostName, openWorktreeSession, start]
  )
}
