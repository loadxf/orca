/** A bot chat filed under an Orca project. One project per chat. */
export type BotChatProjectFiling = {
  chatId: string
  botId: string
  projectId: string
  filedAt: number
}

export type SetBotChatProjectArgs = {
  chatId: string
  botId: string
  /** Null removes the chat from its project. */
  projectId: string | null
}

/** A bot chat and the pane whose status is its own. */
export type BotChatPane = { chatId: string; paneKey: string }
