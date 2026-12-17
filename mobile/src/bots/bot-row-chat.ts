import { botOwnChatTree, latestBotChatId } from '../../../src/shared/bots/bot-chat-tree'
import { translate } from '../i18n/mobile-i18n'
import { readHostMethodReply } from '../host-screen/sidebar-feed/host-sidebar-feed-operations'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { requestBotHomeChat } from './host-bots-read'
import { botChatTreeRead } from './use-phone-bot-chat-tree'

/** The chat a tap on a bot's row opens: its most recently active chat as its own list ranks them,
 *  else its Home Chat. A host too old to list a bot's chats lands on Home. */
export async function askBotRowChat(client: RpcClient, botId: string): Promise<string> {
  const answer = readHostMethodReply(
    await botChatTreeRead.request(client, { botId }),
    botChatTreeRead.interpret
  )
  if (answer.kind === 'failed') {
    throw new Error(
      answer.message || translate('bots.chats.readFailedTitle', 'Couldn’t load chats')
    )
  }
  const latest =
    answer.kind === 'answered' ? latestBotChatId(botOwnChatTree(answer.value).chats) : null
  return latest ?? (await requestBotHomeChat(client, botId))
}
