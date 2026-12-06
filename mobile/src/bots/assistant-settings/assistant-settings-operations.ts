// The assistant's own settings on its computer, as the window's panes read and write them. The host
// answers every write with the settings as it kept them, and refuses a phone not marked as yours.
import * as z from 'zod'
import { BOT_AGENTS } from '../../../../src/shared/bots/bot-record-schemas'
import type { RpcMethodName } from '../../../../src/shared/rpc-contract/rpc-params-catalog.generated'
import type { RpcSendParams } from '../../../../src/shared/rpc-contract/rpc-send-params'
import { hostReadClient } from '../../query/host-read-client'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../transport/rpc/rpc-operation-result-reader'
import { isMobileMethodUnavailableError } from '../../transport/rpc/mobile-method-unavailable'

const allowKind = z.object({ on: z.boolean(), only: z.array(z.string()) })
const routine = z.object({ on: z.boolean(), hour: z.number().int().optional() })

const assistantSettingsSchema = z.looseObject({
  assistantBotId: z.string().nullable(),
  alwaysAllow: z.object({
    'send-outside': allowKind.optional(),
    'shared-work': allowKind.optional(),
    delete: allowKind.optional(),
    'change-bot': allowKind.optional(),
    schedule: allowKind.optional()
  }),
  toolFreeAgent: z.enum(BOT_AGENTS).nullable().catch(null),
  limits: z.object({
    level: z.enum(['off', 'suggestions', 'messages']),
    quietFrom: z.number().int(),
    quietUntil: z.number().int(),
    messagesPerDay: z.number().int(),
    routineRunsPerDay: z.number().int(),
    reviewRunsPerDay: z.number().int()
  }),
  routines: z.object({
    brief: routine.optional(),
    summary: routine.optional(),
    triage: routine.optional(),
    prep: routine.optional()
  }),
  followUps: z.boolean(),
  providerCheck: z
    .looseObject({
      agent: z.string(),
      at: z.number(),
      lines: z.array(z.looseObject({ name: z.string(), ok: z.boolean(), detail: z.string() }))
    })
    .nullable()
})

export type PhoneAssistantSettings = z.output<typeof assistantSettingsSchema>
export type PhoneAssistantLimits = PhoneAssistantSettings['limits']
export type PhoneProviderCheck = NonNullable<PhoneAssistantSettings['providerCheck']>

const settingsRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.fork.assistant-settings',
    method: 'bots.fork.assistantSettings',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('assistant-settings', assistantSettingsSchema)
  })
)

/** The settings, or `unavailable` from a computer too old to serve them to phones. */
export async function readAssistantSettings(
  client: RpcClient
): Promise<PhoneAssistantSettings | 'unavailable'> {
  const reply = await settingsRead.request(hostReadClient(client))
  if (!reply.ok && isMobileMethodUnavailableError(reply.error.code, reply.error.message)) {
    return 'unavailable'
  }
  return settingsRead.interpret(reply)
}

type AssistantSettingWrite = Extract<
  RpcMethodName,
  | 'bots.fork.setAssistantAlwaysAllow'
  | 'bots.fork.setAssistantToolFreeAgent'
  | 'bots.fork.setAssistantLimits'
  | 'bots.fork.setAssistantRoutines'
  | 'bots.fork.setAssistantFollowUps'
>

export type AssistantSettingChange<Method extends AssistantSettingWrite = AssistantSettingWrite> = {
  method: Method
  params: RpcSendParams<Method>
}

function settingWrite<Method extends AssistantSettingWrite>(method: Method) {
  const operation = bindDeferredRpcOperation(
    defineRpcOperation({
      name: method,
      method,
      acceptance: 'require-result-or-throw-message',
      barrier: 'after-caller-barrier',
      read: rpcResultVariant('assistant-settings-written', assistantSettingsSchema)
    })
  )
  return async (client: RpcClient, params: RpcSendParams<Method>) =>
    operation.interpret(await operation.request(client, params, { failWhenDisconnected: true }))
}

const writes: {
  [Method in AssistantSettingWrite]: (
    client: RpcClient,
    params: RpcSendParams<Method>
  ) => Promise<PhoneAssistantSettings>
} = {
  'bots.fork.setAssistantAlwaysAllow': settingWrite('bots.fork.setAssistantAlwaysAllow'),
  'bots.fork.setAssistantToolFreeAgent': settingWrite('bots.fork.setAssistantToolFreeAgent'),
  'bots.fork.setAssistantLimits': settingWrite('bots.fork.setAssistantLimits'),
  'bots.fork.setAssistantRoutines': settingWrite('bots.fork.setAssistantRoutines'),
  'bots.fork.setAssistantFollowUps': settingWrite('bots.fork.setAssistantFollowUps')
}

/** Sends the change; answers the settings as kept, or throws the host's refusal. */
export function sendAssistantSetting<Method extends AssistantSettingWrite>(
  client: RpcClient,
  change: AssistantSettingChange<Method>
): Promise<PhoneAssistantSettings> {
  const write: (typeof writes)[Method] = writes[change.method]
  return write(client, change.params)
}

// Two short chats on its provider, or a pass over the day's chats: minutes, not seconds.
const LONG_RUN_MS = 6 * 60_000

const providerCheckRun = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.fork.check-assistant-provider',
    method: 'bots.fork.checkAssistantProvider',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('assistant-provider-check', assistantSettingsSchema.shape.providerCheck)
  })
)

/** Null when the computer answered without a result. */
export async function runAssistantProviderCheck(
  client: RpcClient
): Promise<PhoneProviderCheck | null> {
  return (
    providerCheckRun.interpret(
      await providerCheckRun.request(client, null, {
        failWhenDisconnected: true,
        timeoutMs: LONG_RUN_MS
      })
    ) ?? null
  )
}

const reviewRun = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.fork.review-assistant-chats-now',
    method: 'bots.fork.reviewAssistantChatsNow',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('assistant-review', z.looseObject({ lines: z.array(z.string()) }))
  })
)

export async function runAssistantReviewNow(client: RpcClient): Promise<string[]> {
  return reviewRun.interpret(
    await reviewRun.request(client, null, { failWhenDisconnected: true, timeoutMs: LONG_RUN_MS })
  ).lines
}
