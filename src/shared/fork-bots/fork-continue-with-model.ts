// "Continue with another model" (plan 5.7): at a usage limit the chat goes on with another agent or
// model, which is given the chat so far as context.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { BOT_AGENTS } from '../bots/bot-record-schemas'
import { BotLaunchSchema } from '../bots/bot-launch'

/** What an older client sent as the chat so far. */
export const MAX_FORK_CONTINUATION_PROMPT_LENGTH = 200_000

export const ForkContinueWithModel = lazyZodSchema(() =>
  z.object({
    sessionId: z.string().min(8).max(128),
    agent: z.enum(BOT_AGENTS),
    launch: BotLaunchSchema.optional(),
    // Older clients send the chat so far; the host now builds it from every record.
    prompt: z.string().min(1).max(MAX_FORK_CONTINUATION_PROMPT_LENGTH).optional()
  })
)

/** The chat's new record and the workspace its tab is in. */
export type ForkContinueWithModelResult = { sessionId: string; workspaceId: string }

export const ForkContinueWithModelLimitParams = lazyZodSchema(() =>
  z.object({ sessionId: z.string().min(8).max(128) })
)

/** `onlyClaude`: the chat's bot is restricted, so the switch stays on Claude Code (plan 5.7). */
export type ForkContinueWithModelLimit = { onlyClaude: boolean }
