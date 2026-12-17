import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  isReopenedChatTabId,
  structuredAgentSessionHostTabId
} from '../../../../../shared/agent-session/view/structured-agent-session-host-tab-id'
import { hasRuntimeRpcErrorCode } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { retireStructuredAgentSessionReadOwner } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner-registry'
import { forgetStructuredSessionSelection } from '@/lib/agent-session/options/structured-agent-session-selection-controller'
import { closeStructuredAgentSession } from '../requests/structured-agent-session-close'
import { withLocalSessionTabCloseOwner } from '../../web-session-tabs-sync/closing/local-session-tab-close-owner'
import { callRuntimeRpc } from '../../rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentSupportsCapability } from '../../rpc/compatibility/runtime-capability-proof'
import { STRUCTURED_AGENT_SESSION_TAB_CLOSE_KEEPS_RUNNING_RUNTIME_CAPABILITY } from '../../../../../shared/agent-session/capabilities/structured-agent-session-surface-capabilities'
import { toRuntimeWorktreeSelector } from '../../rpc/targets/runtime-worktree-selector'

const inFlightRetirements = new Map<string, Promise<boolean>>()

function retirementKey(target: RuntimeClientTarget, worktreeId: string, sessionId: string): string {
  return `${target.kind}:${target.kind === 'environment' ? target.environmentId : 'local'}:${worktreeId}:${sessionId}`
}

export function resolveStructuredSessionHostTabId(sessionId: string, tabId?: string): string {
  return tabId && isReopenedChatTabId(tabId) ? tabId : structuredAgentSessionHostTabId(sessionId)
}

function reportRetirementError(error: unknown, onError?: (error: unknown) => void): void {
  if (onError) {
    onError(error)
  } else {
    console.warn('[structured-agent-session] host retirement failed', error)
  }
}

function isRefusedTabClose(result: unknown): boolean {
  return (
    typeof result === 'object' && result !== null && 'refused' in result && result.refused === true
  )
}

/**
 * Best-effort host cleanup; local removal must never wait for bookkeeping. Resolves false when the
 * host tab close failed, so the host may still list the chat.
 */
export function retireStructuredAgentSessionTab(args: {
  target: RuntimeClientTarget
  worktreeId: string
  sessionId: string
  hostTabId?: string
  provisional?: boolean
  /** A person closed a provisional tab: the host hides the chat, even one its create has yet to make. */
  dismiss?: boolean
  onError?: (error: unknown) => void
  /** Called instead of closing on a paired host too old to keep a closed chat running. */
  hideHere?: () => void
}): Promise<boolean> {
  retireStructuredAgentSessionReadOwner(args.sessionId, args.target)
  forgetStructuredSessionSelection(args.sessionId, args.target)
  const key = retirementKey(args.target, args.worktreeId, args.sessionId)
  const existing = inFlightRetirements.get(key)
  if (existing) {
    return existing
  }
  const hostTabId = resolveStructuredSessionHostTabId(args.sessionId, args.hostTabId)
  const closeSession = async (): Promise<boolean> => {
    try {
      await closeStructuredAgentSession(args.target, args.sessionId)
      return true
    } catch (error) {
      reportRetirementError(error, args.onError)
      return false
    }
  }
  const hostKeepsClosedChats = (): Promise<boolean> =>
    args.target.kind === 'local'
      ? Promise.resolve(true)
      : runtimeEnvironmentSupportsCapability(
          args.target.environmentId,
          STRUCTURED_AGENT_SESSION_TAB_CLOSE_KEEPS_RUNNING_RUNTIME_CAPABILITY
        )
  const dismissSession = async (): Promise<boolean> => {
    try {
      if (!(await hostKeepsClosedChats())) {
        // An older host would stop the launch: hide it in this window and send nothing.
        args.hideHere?.()
        return true
      }
      await closeStructuredAgentSession(args.target, args.sessionId, { dismiss: true })
      return true
    } catch (error) {
      reportRetirementError(error, args.onError)
      return false
    }
  }
  // Why: main echoes the host tab id it was asked to close, never this window's tab id.
  const closeHostTab = () =>
    withLocalSessionTabCloseOwner(args.worktreeId, hostTabId, () =>
      callRuntimeRpc<unknown>(args.target, 'session.tabs.close', {
        worktree: toRuntimeWorktreeSelector(args.worktreeId),
        tabId: hostTabId,
        reason: 'user'
      })
    )
  const run = async (): Promise<boolean> => {
    // A launch's tab may close before its create lands: agentSession.close fences that create too.
    if (args.provisional && args.dismiss) {
      return dismissSession()
    }
    // Provisional local launches may never have published a snapshot row; agentSession.close fences creates and retires any landed tab.
    if (args.provisional && args.target.kind === 'local') {
      return closeSession()
    }
    try {
      if (!args.provisional && !(await hostKeepsClosedChats())) {
        // An older host stops a chat whose tab closes: hide it in this window and send nothing.
        args.hideHere?.()
        return true
      }
      const outcome = await closeHostTab()
      return !isRefusedTabClose(outcome)
    } catch (error) {
      if (hasRuntimeRpcErrorCode(error, 'tab_not_found')) {
        // Published absence means this tab id is already retired (or reopened under a new id), and
        // a tab close never stops a chat; only a cancelled launch is closed here.
        return args.provisional ? closeSession() : true
      }
      reportRetirementError(error, args.onError)
      return false
    }
  }
  const promise = run().finally(() => {
    inFlightRetirements.delete(key)
  })
  inFlightRetirements.set(key, promise)
  return promise
}
