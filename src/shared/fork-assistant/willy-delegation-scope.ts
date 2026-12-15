import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const WillyDelegationScope = lazyZodSchema(() =>
  z
    .array(
      z.strictObject({
        action: z.enum(['bot.launch', 'bot.soul']),
        botId: z.uuid()
      })
    )
    .min(1)
    .max(8)
)

export type WillyDelegationScope = z.output<typeof WillyDelegationScope>

export const WillyAuditEntry = lazyZodSchema(() =>
  z.strictObject({
    at: z.number().finite(),
    request: z.string().regex(/^[a-f0-9]{64}$/),
    actor: z.uuid(),
    actorSessionId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,128}$/)
      .optional(),
    actorKind: z.enum(['bot', 'worker']).optional(),
    command: z
      .string()
      .regex(/^[a-zA-Z.]+$/)
      .max(80),
    grantId: z.uuid().nullable(),
    result: z.enum(['started', 'succeeded', 'failed'])
  })
)

export type WillyDelegationView = {
  enabled: boolean
  grants: {
    id: string
    expiresAt: number
    recipient:
      | { kind: 'handoff'; botId: string; messageId: string }
      | { kind: 'worker'; dispatchId: string; taskId: string }
  }[]
  audit: (z.output<typeof WillyAuditEntry> & { id: string })[]
}
