// Plan 5.2 (A25): the commands that change another bot's soul or give it a skill. For the assistant
// they are asks (A26); the owner's own call writes the file.
import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

const botId = () => z.string().min(1).max(256)

export const ForkProposeSoul = lazyZodSchema(() =>
  z.object({
    botId: botId(),
    soul: z.string().trim().min(1).max(20_000),
    /** Why, shown to the owner with the change. */
    reason: z.string().trim().max(1_000).optional()
  })
)

export const SKILL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/

export const ForkProposeSkill = lazyZodSchema(() =>
  z.object({
    botId: botId(),
    skill: z.string().regex(SKILL_NAME, 'A skill name is lowercase letters, digits and dashes.'),
    content: z.string().trim().min(1).max(50_000),
    reason: z.string().trim().max(1_000).optional()
  })
)

/** Plan 9.3 (A52): text to find in the memory of every bot the caller may read. */
export const ForkSearchMemory = lazyZodSchema(() =>
  z.object({ query: z.string().trim().min(2).max(200) })
)
