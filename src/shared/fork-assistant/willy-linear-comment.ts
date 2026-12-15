import { z } from 'zod'
import { LINEAR_WRITE_BODY_CAP } from '../linear/agent-access'

export const WillyLinearComment = z.strictObject({
  issueId: z.uuid(),
  workspaceId: z.uuid(),
  expectedCredentialRevision: z.number().int().positive(),
  body: z.string().trim().min(1).max(LINEAR_WRITE_BODY_CAP)
})

export const WillyLinearCommentScope = z.strictObject({
  action: z.literal('linear.addIssueComment'),
  args: WillyLinearComment
})
