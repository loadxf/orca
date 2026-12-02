import type {
  BotChatProjectFiling,
  SetBotChatProjectArgs
} from '../../../shared/fork-bots/bot-chat-project-types'
import type { ForkProjectRoom } from '../../../shared/fork-bots/fork-project-room-types'
import type { AssistantAsk } from '../../../shared/fork-assistant/assistant-asks'

/** An answer to an ask: whether Orca took it, and why not. */
export type AssistantAskAnswer = { ok: true } | { ok: false; message: string }

/** Fork-owned bots features: which project each bot chat is filed under. */
export type ForkBotsApi = {
  listChatProjects: () => Promise<BotChatProjectFiling[]>
  setChatProject: (args: SetBotChatProjectArgs) => Promise<void>
  /** Each project's room (plan 7). */
  listProjectRooms: () => Promise<ForkProjectRoom[]>
  onChanged: (callback: () => void) => () => void
  /** The assistant's asks waiting for the owner (plan 5.2); the window's main frame only. */
  listAsks: () => Promise<AssistantAsk[]>
  declineAsk: (args: { id: string }) => Promise<AssistantAskAnswer>
}
