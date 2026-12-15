// mcpServers.signIn.* and signOut: Orca's own sign-in to a server in the host's list, run on the
// host for the device that asks; only that device may wait on, finish or cancel it.
import {
  McpServerSignInFinish,
  McpServerSignInFlow,
  McpServerSignInStart,
  McpServerSignInWait,
  McpServerTarget
} from '../../../../shared/rpc-contract/mcp-servers-params'
import {
  cancelBotToolSignInAttempt,
  finishBotToolSignInAttempt,
  isHostedToolEnrollment,
  startBotToolSignInAttempt,
  waitBotToolSignInAttempt
} from '../../../bots/tool-oauth/bot-tool-sign-in-attempts'
import {
  mcpServerSignInKey,
  mcpServerProviderCheckTarget,
  noSignIn,
  signOutMcpServer
} from '../../../mcp-servers/mcp-host-list-sign-in'
import { rpcCallerOperationKey } from '../callers/rpc-caller-identity'
import { defineMethod, type RpcContext } from '../core'
import { inHostWords } from './bots-tools-owned-sign-in'
import { changed, onHost } from './mcp-servers'
import { prepareVerifiedToolEnrollment, privateEnrollmentStatus } from './verified-tool-enrollment'
import { localEnrollmentOwner } from './verified-enrollment'

const mcpStart = 'mcpServers.signIn.start'

/** The device asking, by the identity its connection proved; only it may wait on, finish or cancel. */
function signInOwner(context: RpcContext): string {
  if (!context.caller) {
    throw new Error('This client can’t sign in to servers on this computer.')
  }
  return rpcCallerOperationKey(context.caller)
}

export const MCP_SERVER_SIGN_IN_METHODS = [
  defineMethod({
    name: 'mcpServers.signIn.start',
    permission: 'workspace',
    params: McpServerSignInStart,
    handler: (params, context) =>
      onHost(context, async () => {
        const enrollment = params.enrollment
          ? await prepareVerifiedToolEnrollment(context, mcpStart, params, params.enrollment, () =>
              mcpServerProviderCheckTarget(params.id)
            )
          : undefined
        const owner = enrollment?.owner ?? signInOwner(context)
        return inHostWords(async () => {
          const key =
            enrollment?.key ??
            (await mcpServerSignInKey(params.id, undefined, { signal: context.signal }))
          if (!key) {
            throw noSignIn()
          }
          const view = await startBotToolSignInAttempt(owner, key, params.mode, enrollment?.hosted)
          return enrollment ? privateEnrollmentStatus(view) : view
        })
      })
  }),
  defineMethod({
    name: 'mcpServers.signOut',
    permission: 'workspace',
    params: McpServerTarget,
    handler: (params, context) =>
      // Sign-in state changes notify clients and advance epoch through `onMcpHostListSignInChanged`.
      onHost(context, async () => changed(await signOutMcpServer(params.id)))
  }),
  defineMethod({
    name: 'mcpServers.signIn.wait',
    permission: 'workspace',
    params: McpServerSignInWait,
    handler: (params, context) =>
      onHost(context, async () => {
        const owner = isHostedToolEnrollment(params.flowId)
          ? localEnrollmentOwner(context, mcpStart)
          : undefined
        const view = await waitBotToolSignInAttempt(
          owner ?? signInOwner(context),
          params.flowId,
          params.afterRevision,
          context.signal
        )
        return owner ? privateEnrollmentStatus(view) : view
      })
  }),
  defineMethod({
    name: 'mcpServers.signIn.finish',
    permission: 'workspace',
    params: McpServerSignInFinish,
    handler: (params, context) =>
      onHost(context, async () => {
        const owner = signInOwner(context)
        return inHostWords(() => finishBotToolSignInAttempt(owner, params.flowId, params.query))
      })
  }),
  defineMethod({
    name: 'mcpServers.signIn.cancel',
    permission: 'workspace',
    params: McpServerSignInFlow,
    handler: (params, context) =>
      onHost(context, async () => {
        const owner = isHostedToolEnrollment(params.flowId)
          ? localEnrollmentOwner(context, mcpStart)
          : undefined
        const view = cancelBotToolSignInAttempt(owner ?? signInOwner(context), params.flowId)
        return owner ? privateEnrollmentStatus(view) : view
      })
  })
]
