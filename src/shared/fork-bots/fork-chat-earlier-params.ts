// The params of reading a continued chat's earlier records and of going back in a new record.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const ForkReadChatEarlierParams = lazyZodSchema(() =>
  z.object({ sessionId: z.string().min(8).max(128) })
)

/** Edit or Retry where the agent cannot go back in place: the chat goes on in a new record of the
 *  same agent from just before the message. `resend` sends the message again there; for Retry,
 *  `itemId` may name the reply, and the person's message before it is the one sent again. */
export const ForkRewindChatParams = lazyZodSchema(() =>
  z.object({
    sessionId: z.string().min(8).max(128),
    itemId: z.string().min(1).max(512),
    resend: z.boolean().optional()
  })
)
