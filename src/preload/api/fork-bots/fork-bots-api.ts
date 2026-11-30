import type {
  BotChatProjectFiling,
  SetBotChatProjectArgs
} from '../../../shared/fork-bots/bot-chat-project-types'

/** Fork-owned bots features: which project each bot chat is filed under. */
export type ForkBotsApi = {
  listChatProjects: () => Promise<BotChatProjectFiling[]>
  setChatProject: (args: SetBotChatProjectArgs) => Promise<void>
  onChanged: (callback: () => void) => () => void
}
