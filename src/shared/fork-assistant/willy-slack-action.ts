import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const SlackSenderTarget = lazyZodSchema(() =>
  z.strictObject({
    accountId: z.string().min(1).max(128),
    appId: z.string().regex(/^A[A-Z0-9]{1,63}$/)
  })
)

export const WillySlackPost = lazyZodSchema(() =>
  z.strictObject({
    expectedSender: SlackSenderTarget,
    ref: z.string().regex(/^slack:T[A-Z0-9]{1,63}:[CGD][A-Z0-9]{1,63}$/),
    text: z.string().min(1).max(40_000)
  })
)

export const WillySlackPostScope = lazyZodSchema(() =>
  z.strictObject({
    action: z.literal('slack.post'),
    args: WillySlackPost
  })
)

const SlackPostCall = lazyZodSchema(() =>
  z.strictObject({
    sessionId: z.string().min(1),
    verb: z.literal('post'),
    expectedSender: SlackSenderTarget,
    ref: WillySlackPost.shape.ref,
    args: z.strictObject({ text: WillySlackPost.shape.text, postId: z.string().min(1).max(128) })
  })
)

export function willySlackPostArgs(method: string, params: unknown) {
  if (method !== 'connector.act') {
    return undefined
  }
  const parsed = SlackPostCall.safeParse(params).data
  return (
    parsed && { expectedSender: parsed.expectedSender, ref: parsed.ref, text: parsed.args.text }
  )
}
