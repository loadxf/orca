import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { BotGroupThreadName } from '../bots/bot-group-schema'
import { BOT_ITEM_STATUSES } from '../bots/bot-items'
import { BOT_AGENTS } from '../bots/bot-record-schemas'
import { SKILL_NAME } from './assistant-propose-params'
import { WILLY_BOT_ID } from './willy-owner-id'
import { willyGoogleActionSchemas } from './willy-google-actions'
import { WillyAccountSelectionScopes } from './willy-account-selection'
import { WillyArtifactScopes } from './willy-artifact-actions'
import { WillySlackPostScope } from './willy-slack-action'
import { WillyJiraCommentScope } from './willy-jira-comment'
import { WillyWebhookCallScope } from './willy-webhook-call'
import { WillyLinearCommentScope } from './willy-linear-comment'
import { PROVIDER_CHECK_OUTCOMES } from '../rpc-contract/provider-check-params'
import { WillyEnrollmentScopes } from './willy-provider-enrollment'
import { WillyHostedSetupScopes } from './willy-hosted-setup'
import { ProviderAccountReconciliation } from './provider-account-reconciliation'
import { WILLY_EXACT_BUSINESS_METHODS } from './willy-exact-business-methods'

export const WillyDelegationScope = lazyZodSchema(() => {
  const botId = z.uuid()
  const sessionId = z.string().min(8).max(128)
  const groupId = z.string().min(1).max(256)
  const modelSelection = {
    sessionId,
    agent: z.enum(BOT_AGENTS),
    launch: z
      .strictObject({
        model: z.string().min(1).max(512),
        options: z
          .strictObject({
            effort: z.string().min(1).max(512).optional(),
            fastMode: z.enum(['true', 'false']).optional()
          })
          .optional()
      })
      .optional()
  }
  return z
    .array(
      z.discriminatedUnion('action', [
        ...willyGoogleActionSchemas(),
        ...WillyAccountSelectionScopes,
        ...WillyArtifactScopes,
        WillySlackPostScope,
        WillyJiraCommentScope,
        WillyWebhookCallScope,
        WillyLinearCommentScope,
        ...WillyEnrollmentScopes,
        ...WillyHostedSetupScopes,
        z.strictObject({
          action: z.literal('business.effect'),
          method: z.enum(WILLY_EXACT_BUSINESS_METHODS),
          digest: z.string().regex(/^[a-f0-9]{64}$/)
        }),
        z.strictObject({ action: z.literal('bot.launch'), botId }),
        z.strictObject({ action: z.literal('bot.soul'), botId }),
        z.strictObject({ action: z.literal('bot.pause'), botId, paused: z.boolean() }),
        z.strictObject({
          action: z.literal('bot.writeSkill'),
          botId,
          skill: z.string().regex(SKILL_NAME)
        }),
        z.strictObject({
          action: z.literal('bot.skill'),
          botId,
          repoId: z.string().min(1).max(512),
          skill: z.string().min(1).max(512),
          on: z.boolean()
        }),
        z.strictObject({
          action: z.literal('project.assignBot'),
          botId,
          projectId: z.string().min(1).max(512),
          assigned: z.boolean()
        }),
        z.strictObject({ action: z.literal('chat.finish'), sessionId }),
        z.strictObject({ action: z.literal('chat.unarchive'), sessionId }),
        z.strictObject({ action: z.literal('chat.continue'), ...modelSelection }),
        z.strictObject({ action: z.literal('chat.switchModel'), ...modelSelection }),
        z.strictObject({ action: z.literal('project.approveJoin'), offerId: z.uuid() }),
        z.strictObject({
          action: z.literal('item.status'),
          uid: z.uuid(),
          status: z.enum(BOT_ITEM_STATUSES)
        }),
        z.strictObject({
          action: z.literal('item.snooze'),
          uid: z.uuid(),
          until: z.number().int().positive().nullable()
        }),
        z.strictObject({
          action: z.literal('schedule.enable'),
          id: z.string().min(1).max(256),
          enabled: z.boolean()
        }),
        z.strictObject({
          action: z.literal('projectGroup.rename'),
          groupId,
          name: z.string().trim().min(1).max(256)
        }),
        z.strictObject({
          action: z.literal('repo.visibility'),
          repo: z.string().regex(/^id:[a-zA-Z0-9_-]{1,128}$/),
          hidden: z.boolean()
        }),
        z.strictObject({ action: z.literal('room.newThread'), groupId }),
        z.strictObject({
          action: z.literal('room.renameThread'),
          groupId,
          threadId: z.string().min(1).max(256),
          title: BotGroupThreadName
        }),
        z.strictObject({
          action: z.literal('computer.bot'),
          botId,
          control: z.enum(['open', 'pause', 'resume'])
        })
      ])
    )
    .min(1)
    .max(8)
    .refine(
      (scope) =>
        scope.every(
          (entry) => entry.action !== 'bot.soul' || entry.botId.toLowerCase() !== WILLY_BOT_ID
        ),
      'Willy’s SOUL cannot be included in a task grant.'
    )
})

export type WillyDelegationScope = z.output<typeof WillyDelegationScope>

export const WillyAuditEntry = lazyZodSchema(() =>
  z.strictObject({
    at: z.number().finite(),
    request: z.string().regex(/^[a-f0-9]{64}$/),
    actor: z.union([z.uuid(), z.literal('owner'), z.literal('system')]),
    actorSessionId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,128}$/)
      .optional(),
    actorKind: z.enum(['bot', 'worker']).optional(),
    command: z
      .string()
      .regex(/^[a-zA-Z][a-zA-Z0-9.]*$/)
      .max(80),
    grantId: z.uuid().nullable(),
    ownerDecision: z.enum(['approved', 'declined']).optional(),
    providerOutcome: z.enum(PROVIDER_CHECK_OUTCOMES).optional(),
    reconciliation: ProviderAccountReconciliation.optional(),
    delegation: z
      .strictObject({
        event: z.enum([
          'issued',
          'attached',
          'revoked',
          'expired',
          'switch-off',
          'restart',
          'switch'
        ]),
        recipientBotId: z.uuid().optional(),
        sessionId: z
          .string()
          .regex(/^[a-zA-Z0-9_-]{1,128}$/)
          .optional(),
        dispatchId: z
          .string()
          .regex(/^[a-zA-Z0-9_-]{1,128}$/)
          .optional(),
        taskId: z
          .string()
          .regex(/^[a-zA-Z0-9_-]{1,128}$/)
          .optional(),
        expiresAt: z.number().finite().optional(),
        scopes: z
          .array(z.string().regex(/^[a-zA-Z][a-zA-Z0-9.]*$/))
          .max(8)
          .optional(),
        enabled: z.boolean().optional()
      })
      .optional(),
    result: z.enum(['started', 'pending', 'succeeded', 'failed', 'declined'])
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
