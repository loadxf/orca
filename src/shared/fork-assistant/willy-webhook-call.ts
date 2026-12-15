import { z } from 'zod'
import { WebhookCallShow } from '../rpc-contract/webhooks-params'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const WillyWebhookCall = lazyZodSchema(() => WebhookCallShow.required().strict())
export const WillyWebhookCallScope = lazyZodSchema(() =>
  z.strictObject({
    action: z.literal('webhooks.call'),
    args: WillyWebhookCall
  })
)
