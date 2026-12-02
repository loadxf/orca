import type {
  BotChatProjectFiling,
  SetBotChatProjectArgs
} from '../../../shared/fork-bots/bot-chat-project-types'
import type { ForkProjectRoom } from '../../../shared/fork-bots/fork-project-room-types'

/** Fork-owned bots features: which project each bot chat is filed under. */
export type ForkBotsApi = {
  listChatProjects: () => Promise<BotChatProjectFiling[]>
  setChatProject: (args: SetBotChatProjectArgs) => Promise<void>
  /** Each project's room (plan 7). */
  listProjectRooms: () => Promise<ForkProjectRoom[]>
  onChanged: (callback: () => void) => () => void
}
