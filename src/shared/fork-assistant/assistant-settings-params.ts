// The assistant's own settings as a phone writes them: the same values the window's panes save. Strict,
// so a field the window never sends is refused instead of stored.
import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { BOT_AGENTS } from '../bots/bot-record-schemas'

const hour = () => z.number().int().min(0).max(23)
const dailyCap = () => z.number().int().min(0).max(1000)

// An email address or a bot's name, as the window's comma-separated field holds them.
const narrowing = () => z.array(z.string().trim().min(1).max(320)).max(100)
/** One kind at a time, so a saved list the window allowed (it caps nothing) never blocks a switch:
 *  `only` left out keeps the kind's saved list. */
export const AssistantSetAlwaysAllow = lazyZodSchema(() =>
  z.strictObject({
    kind: z.enum(['send-outside', 'shared-work', 'delete', 'change-bot', 'schedule']),
    on: z.boolean(),
    only: narrowing().optional()
  })
)

export const AssistantSetToolFreeAgent = lazyZodSchema(() =>
  // Null runs its parts with no tools on its own agent.
  z.strictObject({ agent: z.enum(BOT_AGENTS).nullable() })
)

export const AssistantSetLimits = lazyZodSchema(() =>
  z.strictObject({
    limits: z.strictObject({
      level: z.enum(['off', 'suggestions', 'messages']),
      quietFrom: hour(),
      quietUntil: hour(),
      messagesPerDay: dailyCap(),
      routineRunsPerDay: dailyCap(),
      reviewRunsPerDay: dailyCap()
    })
  })
)

const routine = () => z.strictObject({ on: z.boolean(), hour: hour().optional() })

export const AssistantSetRoutines = lazyZodSchema(() =>
  z.strictObject({
    routines: z.strictObject({
      brief: routine().optional(),
      summary: routine().optional(),
      triage: routine().optional(),
      prep: routine().optional()
    })
  })
)

export const AssistantSetFollowUps = lazyZodSchema(() => z.strictObject({ on: z.boolean() }))
