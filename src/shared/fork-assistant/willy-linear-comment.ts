import { z } from 'zod'
import { LINEAR_WRITE_BODY_CAP } from '../linear/agent-access'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const WillyLinearComment = lazyZodSchema(() =>
  z.strictObject({
    issueId: z.uuid(),
    workspaceId: z.uuid(),
    expectedCredentialRevision: z.number().int().positive(),
    body: z.string().trim().min(1).max(LINEAR_WRITE_BODY_CAP)
  })
)

export const WillyLinearCommentScope = lazyZodSchema(() =>
  z.strictObject({
    action: z.literal('linear.addIssueComment'),
    args: WillyLinearComment
  })
)
