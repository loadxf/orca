import type { BotChatProjectFiling } from './bot-chat-project-types'

/** The project's room and the bot chats filed under it, drawn as one sidebar row under its header
 *  (fork-owned). The renderer inserts it after planning; the shared planner never emits it. */
export type ForkProjectChatsRow = {
  type: 'fork-project-chats'
  key: string
  projectId: string
  /** The project's room, listed first; null while the project has none with bots in it. */
  roomGroupId: string | null
  filings: readonly BotChatProjectFiling[]
}
