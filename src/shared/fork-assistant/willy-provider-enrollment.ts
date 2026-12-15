import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { isQualifiedPluginKey } from '../plugins/frames/plugin-tab-key'
import { GOOGLE_SERVICE_CHOICES, googleChoices } from '../google/google-scopes'
import {
  LOCAL_ACCOUNT_ENROLL,
  LocalAccountEnrollmentParams,
  LocalAccountEnrollmentTarget
} from '../rpc-contract/accounts/local-account-enrollment-params'

const https = () =>
  z.url({ protocol: /^https$/ }).refine((address) => {
    const url = new URL(address)
    return !url.username && !url.password && !url.search && !url.hash
  })

export const EnrollmentOAuthTarget = lazyZodSchema(() =>
  z.strictObject({
    url: https(),
    issuer: https(),
    resource: https(),
    scope: z
      .array(z.string().min(1).max(256).regex(/^\S+$/))
      .min(1)
      .max(64)
      .transform((scopes) => [...new Set(scopes)].sort())
  })
)

const BotTool = lazyZodSchema(() =>
  z.strictObject({
    botId: z.uuid(),
    name: z.string().min(1).max(256),
    mode: z.literal('routed'),
    enrollment: EnrollmentOAuthTarget
  })
)
const McpServer = lazyZodSchema(() =>
  z.strictObject({
    id: z.string().min(1).max(256),
    mode: z.literal('routed'),
    enrollment: EnrollmentOAuthTarget
  })
)
const PluginConsent = lazyZodSchema(() =>
  z.strictObject({
    pluginKey: z.string().refine(isQualifiedPluginKey),
    decision: z.literal('approve'),
    approvalFingerprint: z.string().min(1).max(128),
    reviewedFingerprint: z.string().min(1).max(256).optional()
  })
)
const GoogleStart = lazyZodSchema(() =>
  z.strictObject({
    account: z.email().max(320),
    services: z.array(z.enum(GOOGLE_SERVICE_CHOICES)).min(1).max(3).transform(googleChoices),
    enrollment: z.strictObject({ clientId: z.string().min(1).max(256) })
  })
)
export const OrcaAccountTarget = lazyZodSchema(() =>
  z.strictObject({
    profileId: z.string().min(1).max(128),
    userId: z.string().min(1).max(256),
    origin: https().refine((address) => new URL(address).origin === address),
    clientId: z.string().min(1).max(256),
    serverClientId: z.string().min(1).max(256),
    scopes: z
      .array(z.string().min(1).max(256).regex(/^\S+$/))
      .min(1)
      .max(32)
      .transform((scopes) => [...new Set(scopes)].sort())
  })
)
const OrcaStart = lazyZodSchema(() =>
  z.strictObject({
    switchAccount: z.boolean().default(false),
    approveInBrowser: z.literal(true),
    enrollment: OrcaAccountTarget
  })
)
export const SlackInstalledTarget = lazyZodSchema(() =>
  z.strictObject({
    account: z.string().min(1).max(256),
    appId: z.string().regex(/^A[A-Z0-9]{1,63}$/)
  })
)
const SlackAdopt = lazyZodSchema(() =>
  z.strictObject({
    botId: z.uuid(),
    teamId: z.string().regex(/^T[A-Z0-9]{1,63}$/),
    enrollment: SlackInstalledTarget
  })
)
const PluginEnable = lazyZodSchema(() =>
  z.strictObject({
    pluginKey: z.string().refine(isQualifiedPluginKey),
    enabled: z.literal(true),
    approvalFingerprint: z.string().min(1).max(128)
  })
)

const methods = {
  [LOCAL_ACCOUNT_ENROLL]: LocalAccountEnrollmentParams,
  'bots.tools.signIn.start': BotTool,
  'mcpServers.signIn.start': McpServer,
  'plugins.consent': PluginConsent,
  'google.signIn.start': GoogleStart,
  'orcaAccount.signIn.start': OrcaStart,
  'bots.slack.adoptApp': SlackAdopt,
  'plugins.setEnabled': PluginEnable
} as const

export function isWillyEnrollmentMethod(method: string): method is keyof typeof methods {
  return Object.hasOwn(methods, method)
}

export function willyEnrollmentArgs(method: string, params: unknown) {
  if (
    !isWillyEnrollmentMethod(method) ||
    !params ||
    typeof params !== 'object' ||
    Array.isArray(params)
  ) {
    return undefined
  }
  // The parsed RPC contract may materialize optional undefined fields.
  return methods[method].safeParse(
    Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined))
  ).data
}

export const WillyEnrollmentScopes = [
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal(LOCAL_ACCOUNT_ENROLL), args: LocalAccountEnrollmentTarget })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('bots.tools.signIn.start'), args: BotTool })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('mcpServers.signIn.start'), args: McpServer })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('plugins.consent'), args: PluginConsent })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('google.signIn.start'), args: GoogleStart })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('orcaAccount.signIn.start'), args: OrcaStart })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('bots.slack.adoptApp'), args: SlackAdopt })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('plugins.setEnabled'), args: PluginEnable })
  )
] as const
