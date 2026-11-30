import type { BotChatProjectFiling } from './bot-chat-project-types'

/** The bot chats filed under one project, drawn as one sidebar row under its header (fork-owned).
 *  The renderer inserts it after planning; the shared planner never emits it. */
export type ForkProjectChatsRow = {
  type: 'fork-project-chats'
  key: string
  projectId: string
  filings: readonly BotChatProjectFiling[]
}
