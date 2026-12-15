import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const WillyJiraComment = lazyZodSchema(() =>
  z.strictObject({
    key: z.string().regex(/^[1-9][0-9]{0,31}$/),
    siteId: z
      .string()
      .min(1)
      .max(128)
      .refine((id) => id !== 'all'),
    expectedAccountId: z.string().min(1).max(256),
    body: z.string().trim().min(1).max(65_536)
  })
)

export const WillyJiraCommentScope = lazyZodSchema(() =>
  z.strictObject({
    action: z.literal('jira.addIssueComment'),
    args: WillyJiraComment
  })
)
