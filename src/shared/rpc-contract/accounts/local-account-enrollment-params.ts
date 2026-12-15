import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { ProviderAccountIdentifier } from '../../fork-assistant/provider-account-reconciliation'

export const LOCAL_ACCOUNT_ENROLL = 'accounts.localEnroll'
export const LOCAL_ACCOUNT_ENROLL_STATUS = 'accounts.localEnrollStatus'

const providerId = () =>
  z
    .string()
    .min(1)
    .max(256)
    .regex(/^[a-zA-Z0-9_.:@{}-]+$/)
const jiraSite = () => z.string().regex(/^https:\/\/[a-z0-9][a-z0-9-]*\.atlassian\.net$/)

const reconciledProviders = () =>
  [
    z.strictObject({
      provider: z.literal('antigravity'),
      intendedAccount: ProviderAccountIdentifier
    }),
    z.strictObject({ provider: z.literal('opencode'), intendedAccount: ProviderAccountIdentifier }),
    z.strictObject({ provider: z.literal('devin'), intendedAccount: ProviderAccountIdentifier })
  ] as const

const providerTargets = () =>
  [
    z.strictObject({
      provider: z.literal('claude'),
      target: z.strictObject({ email: z.email().max(320), organizationId: z.uuid().nullable() })
    }),
    z.strictObject({
      provider: z.literal('codex'),
      target: z.strictObject({ accountId: providerId(), workspaceId: providerId().nullable() })
    }),
    z.strictObject({
      provider: z.literal('linear'),
      target: z.strictObject({ organizationId: z.uuid(), userId: z.uuid() })
    }),
    z.strictObject({
      provider: z.literal('jira'),
      target: z.strictObject({ site: jiraSite(), accountId: providerId() })
    }),
    z.strictObject({
      provider: z.literal('bitbucket'),
      target: z.strictObject({ accountId: providerId() })
    })
  ] as const

export const LocalAccountEnrollmentTarget = lazyZodSchema(() =>
  z.discriminatedUnion('provider', [...providerTargets(), ...reconciledProviders()])
)

export const LocalAccountEnrollmentParams = lazyZodSchema(() => {
  const [claude, codex, linear, jira, bitbucket] = providerTargets()
  const [antigravity, opencode, devin] = reconciledProviders()
  return z.discriminatedUnion('provider', [
    claude.partial({ target: true }),
    codex.partial({ target: true }),
    linear.partial({ target: true }),
    jira.partial({ target: true }),
    bitbucket.partial({ target: true }),
    antigravity.partial({ intendedAccount: true }),
    opencode.partial({ intendedAccount: true }),
    devin.partial({ intendedAccount: true })
  ])
})

export const LocalAccountEnrollmentFlowParams = lazyZodSchema(() =>
  z.strictObject({ flowId: z.uuid(), cancel: z.literal(true).optional() })
)

export type LocalAccountEnrollmentRequest = z.output<typeof LocalAccountEnrollmentParams>
export type ProviderCliEnrollment = Extract<
  LocalAccountEnrollmentRequest,
  { provider: 'claude' | 'codex' | 'antigravity' | 'opencode' | 'devin' }
>
export type CredentialEnrollment = Exclude<LocalAccountEnrollmentRequest, ProviderCliEnrollment>

export const JiraCredentialEnrollmentSite = lazyZodSchema(jiraSite)
