import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const ProviderAccountIdentifier = lazyZodSchema(() =>
  z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:{}-]{0,95}$/)
)

export const ProviderAccountReconciliation = lazyZodSchema(() =>
  z.strictObject({
    flowId: z.uuid(),
    provider: z.enum([
      'github',
      'linear',
      'slack',
      'slack-app',
      'composio',
      'antigravity',
      'opencode',
      'devin'
    ]),
    phase: z.enum(['started', 'finished', 'revoked', 'expired', 'late_return']),
    intended: ProviderAccountIdentifier.optional(),
    actual: ProviderAccountIdentifier.optional(),
    connectionId: ProviderAccountIdentifier.optional(),
    account: z.enum(['matched', 'mismatch', 'verified', 'unverified']),
    credential: z.enum([
      'not_attempted',
      'unknown',
      'observed_persisted',
      'staged_only',
      'observed_absent'
    ]),
    lastKnownCredential: z
      .enum(['observed_persisted', 'staged_only', 'observed_absent'])
      .optional(),
    observedAt: z.number().finite().optional(),
    noticeSessionId: z.string().min(1).max(256).optional(),
    installationTarget: z.enum(['unverified']).optional()
  })
)

export type ProviderAccountReconciliation = z.output<typeof ProviderAccountReconciliation>
