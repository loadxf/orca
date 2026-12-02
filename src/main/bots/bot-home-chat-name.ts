// Orca once named the bot's one Chat Home; every Home now gives the name up and is titled from its content.
import type { Bot } from '../../shared/bot-types'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import type { StructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-host'

/** The name Orca gave the bot's Chat. */
export const BOT_CHAT_NAME = 'Home'

/** A chat Orca named Home: the bot's Chat, or one replaced before replaced Homes were renamed. */
export function bearsBotHomeName(conversation: {
  conversationName?: string
  conversationNameSource?: 'user'
}): boolean {
  return (
    conversation.conversationName === BOT_CHAT_NAME &&
    conversation.conversationNameSource === 'user'
  )
}

export type BotHomeHost = Pick<
  StructuredAgentSessionHost,
  'setUserConversationName' | 'isSessionTabVisible' | 'setSessionTabVisibility'
> & {
  deps: {
    store: Pick<StructuredAgentSessionHost['deps']['store'], 'listConversations'>
  }
}

/** A new Home Chat is named from its content, as any chat is. The Home it replaced keeps no tab, even
 *  when its stop won but its tab bookkeeping lost a race, so no restore reopens it. */
export async function nameNewHome(
  host: BotHomeHost,
  bot: Bot & { chatSessionId: string },
  replaced: string | null | undefined
): Promise<void> {
  if (replaced && host.isSessionTabVisible(replaced)) {
    await host.setSessionTabVisibility(replaced, false)
  }
  await releaseHomeNames(host, bot)
}

/** Every chat in the bot's home Orca named Home, its current Chat too, gives up the name and is named
 *  from its content. Naming is metadata: a chat that cannot be renamed keeps its name, blocking nothing. */
export async function releaseHomeNames(host: BotHomeHost, bot: Bot): Promise<void> {
  const home = folderWorkspaceKey(bot.folderWorkspaceId)
  for (const conversation of host.deps.store.listConversations()) {
    if (conversation.location.workspaceId === home && bearsBotHomeName(conversation)) {
      await host
        .setUserConversationName(conversation.sessionId, BOT_CHAT_NAME, 'release')
        .catch((error: unknown) => console.warn('[bots] releasing a Home Chat name failed:', error))
    }
  }
}
