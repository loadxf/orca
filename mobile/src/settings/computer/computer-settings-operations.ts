// What Settings › a computer reads and writes on that computer: its Bots switch, and its Orca plugins.
import * as z from 'zod'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../transport/rpc/rpc-operation-result-reader'

/** The desktop's Settings › Bots › Enable bots; a team that turned bots off refuses it. */
export const computerBotsEnabledWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'settings.update-bots-enabled',
    method: 'settings.update',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('bots-enabled-written', z.unknown())
  })
)

// The fields of the shared PluginHostListEntry the phone shows; optional ones are absent on older hosts.
const pluginListSchema = z.array(
  z.looseObject({
    pluginKey: z.string(),
    name: z.string(),
    version: z.string(),
    publisher: z.string(),
    description: z.string().optional(),
    // A status a newer host adds reads as invalid, so it shows without a switch.
    status: z
      .enum(['running', 'restarting', 'idle', 'pending', 'disabled', 'errored', 'invalid'])
      .catch('invalid'),
    requiredByTeam: z.literal(true).optional(),
    blockedByKillList: z.unknown().optional()
  })
)

export type PhoneOrcaPlugin = z.output<typeof pluginListSchema>[number]

export const computerPluginsRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'plugins.list-for-settings',
    method: 'plugins.list',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('orca-plugins', pluginListSchema)
  })
)

/** The computer's plugin master switch; an older desktop refuses it, so the phone asks for an update. */
export const computerPluginSystemRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'plugins.get-system-enabled',
    method: 'plugins.getSystemEnabled',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('plugin-system', z.looseObject({ enabled: z.boolean() }))
  })
)

export const computerPluginSystemWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'plugins.set-system-enabled-from-settings',
    method: 'plugins.setSystemEnabled',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('plugin-system-set', z.looseObject({ enabled: z.boolean() }))
  })
)

/** Turns a plugin on or off; on, a plugin that runs code first answers `approval_required`. */
export const computerPluginEnabledWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'plugins.set-enabled-from-settings',
    method: 'plugins.setEnabled',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('orca-plugins-after-set', pluginListSchema)
  })
)

// What an `approval_required` refusal carries (the shared PluginApprovalRequest), as the phone shows it.
const approvalRequestSchema = z.looseObject({
  pluginKey: z.string(),
  name: z.string(),
  version: z.string(),
  approvalFingerprint: z.string(),
  why: z.string(),
  grants: z.looseObject({
    executionDescription: z.string(),
    capabilities: z.array(z.looseObject({ kind: z.string(), description: z.string() })),
    contributions: z.array(z.looseObject({ kind: z.string(), name: z.string() })),
    // Commands it runs in place of Orca's own; the approval must show them, as the CLI does.
    replacements: z.array(z.looseObject({ command: z.string(), action: z.string() })).optional()
  })
})

export type PhonePluginApproval = z.output<typeof approvalRequestSchema>

/** The approval a refusal asks for, or null for any other refusal. */
export function pluginApprovalOf(error: {
  code: string
  data?: unknown
}): PhonePluginApproval | null {
  if (error.code !== 'approval_required' && error.code !== 'approval_stale') {
    return null
  }
  const parsed = approvalRequestSchema.safeParse(error.data)
  return parsed.success ? parsed.data : null
}
