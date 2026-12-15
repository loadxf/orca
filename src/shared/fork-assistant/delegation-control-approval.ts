import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const DELEGATION_CONTROL_PROPOSAL = 'bots.fork.proposeDelegationControl'
export const DelegationControlProposal = lazyZodSchema(() =>
  z.discriminatedUnion('action', [
    z.strictObject({ action: z.literal('setEnabled'), enabled: z.boolean() }),
    z.strictObject({ action: z.literal('revoke'), grantId: z.uuid() })
  ])
)
