import { defineMethod } from '../../../core'
import { CloseParams } from '../../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-params'
import '../../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-continue-params'
import '../../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-rename-params'
import '../../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-queued-edit-params'
import {
  requireStructuredCapability,
  requireStructuredCleanupHost
} from '../creation/structured-agent-session-gate'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../../../shared/workspace-layout/layout-owner-switch'
import { runsForBot } from '../../../../../bots/bot-session-tabs'
import { forkCallerTokens } from '../../../../../fork-bots/fork-caller-tokens'
import { getStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import {
  noteStructuredAgentSessionClose,
  noteStructuredAgentSessionDismissal
} from '../creation/structured-agent-session-close-before-create'
import {
  captureStructuredSessionSurface,
  retireCapturedStructuredSessionSurface
} from '../../../../agent-session/lifecycle/structured-agent-session-close'

export const STRUCTURED_AGENT_SESSION_CLOSE_METHOD = defineMethod({
  // Close only provider/in-memory state, preserving record/journal for future attachment.
  name: 'agentSession.close',
  permission: 'workspace',
  params: CloseParams,
  handler: async (params, ctx) => {
    requireStructuredCapability(ctx)
    const hasRecord =
      (getStructuredAgentSessionHost()?.deps.store.getConversation(params.sessionId) ?? null) !==
      null
    // A dismissed tab only hides, as any tab close does; a bot's thread or run keeps working when
    // its tab closes too, waiting in the bot's Activity.
    const keepRunning = params.dismiss === true || runsForBot(ctx.runtime.bots, params.sessionId)
    // Record close before requiring host so even failed closes fence racing creates.
    if (params.dismiss) {
      noteStructuredAgentSessionDismissal(params.sessionId, hasRecord)
      if (!hasRecord) {
        // Nothing to hide yet: the create, when it lands, puts the chat in the background.
        return { ok: true as const }
      }
    } else if (ORCA_LAYOUT_OWNER_IS_MAIN && !keepRunning) {
      noteStructuredAgentSessionClose(params.sessionId, hasRecord)
    }
    const host = requireStructuredCleanupHost(ctx)
    const surface = captureStructuredSessionSurface(host, params.sessionId, ctx.runtime)
    try {
      const result = await retireCapturedStructuredSessionSurface(
        host,
        params.sessionId,
        surface,
        ctx.runtime,
        keepRunning
      )
      if (result.error !== undefined) {
        throw result.error
      }
    } finally {
      if (!keepRunning) {
        await host.close(params.sessionId, 'user-close')
        // Fork: a closed chat's caller token stops working; a reopen mints a new one.
        forkCallerTokens.revokeSession(params.sessionId)
      }
    }
    return { ok: true as const }
  }
})
