import { willyEnrollmentArgs } from '../../../../../shared/fork-assistant/willy-provider-enrollment'
import { forkCallerOf } from '../../../../fork-bots/fork-caller'
import { willyEffectGuard } from '../../../../fork-assistant/willy-owner-authority'
import {
  approvePluginFromCli,
  pluginCliApprovalRequest,
  type PluginCliApprovalService,
  type PluginConsentWrite
} from '../../../../plugins/cli/plugin-cli-approval'
import type { RpcContext } from '../../core'
import type { z } from 'zod'
import type { PluginRpcConsentParams } from '../../../../../shared/rpc-contract/plugins/plugins-params'
import { PluginApprovalRequiredError } from '../../../../../shared/plugins/approval/plugin-cli-approval'

export async function approveVerifiedPlugin(
  service: PluginCliApprovalService,
  applyConsent: (request: PluginConsentWrite) => Promise<void>,
  method: 'plugins.consent' | 'plugins.setEnabled',
  params: { pluginKey: string; approvalFingerprint?: string; reviewedFingerprint?: string },
  context: RpcContext
) {
  const actor = forkCallerOf(context)
  const args = willyEnrollmentArgs(method, params)
  const current = args && willyEffectGuard(actor, method, args)
  if (actor.kind !== 'bot' || !current) {
    return undefined
  }
  current()
  if (
    params.reviewedFingerprint &&
    service.findValidPlugin(params.pluginKey)?.consentFingerprint !== params.reviewedFingerprint
  ) {
    throw new Error('The installed plugin permissions changed.')
  }
  await approvePluginFromCli({
    service,
    applyConsent,
    pluginKey: params.pluginKey,
    approvalFingerprint: params.approvalFingerprint,
    action: 'enable',
    caller: context.caller,
    verified: { actor: `cli:verified-bot:${actor.botId}`, current }
  })
  return { pluginKey: params.pluginKey, state: 'approved' as const }
}

export async function applyPluginConsentRpc(
  service: PluginCliApprovalService,
  applyConsent: (request: PluginConsentWrite) => Promise<void>,
  params: z.infer<typeof PluginRpcConsentParams>,
  context: RpcContext
) {
  const verified = await approveVerifiedPlugin(
    service,
    applyConsent,
    'plugins.consent',
    params,
    context
  )
  if (verified) {
    return verified
  }
  if (params.decision === 'keep-disabled') {
    await applyConsent({
      pluginKey: params.pluginKey,
      reviewedFingerprint: params.reviewedFingerprint ?? '',
      decision: 'keep-disabled'
    })
    return undefined
  }
  const plugin = service.findValidPlugin(params.pluginKey)
  if (
    plugin &&
    params.reviewedFingerprint !== undefined &&
    params.reviewedFingerprint !== plugin.consentFingerprint
  ) {
    throw new PluginApprovalRequiredError(pluginCliApprovalRequest(plugin, 'enable'), true)
  }
  await approvePluginFromCli({
    service,
    applyConsent,
    pluginKey: params.pluginKey,
    approvalFingerprint: params.approvalFingerprint,
    action: 'enable',
    caller: context.caller
  })
  return undefined
}
