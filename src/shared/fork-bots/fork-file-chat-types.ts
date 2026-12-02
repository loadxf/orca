import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** `orca bot file --project <name or id>`: the calling chat files itself, or a new chat, there. */
export const ForkFileChat = lazyZodSchema(() =>
  z.object({ project: z.string().trim().min(1).max(512) })
)

/** What the filing did: this chat filed, a new chat started and filed (a later message named the
 *  project), or a Join card shown (the bot is not on the project), each with the line the bot is told. */
export type ForkFileChatResult = {
  outcome: 'filed' | 'new-chat' | 'join-card'
  projectId: string
  projectName: string
  chatId: string
  message: string
}
