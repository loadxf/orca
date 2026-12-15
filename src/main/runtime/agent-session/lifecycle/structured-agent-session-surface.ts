// Capture and retire a structured agent session's tab/presentation surface during close.
import type { StructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { getStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { OrcaRuntimeService } from '../../orca-runtime'

export type StructuredSessionSurfaceRuntime = Pick<
  OrcaRuntimeService,
  | 'currentLocalStructuredSessionPresentation'
  | 'captureStructuredAgentSessionPresentation'
  | 'retireStructuredAgentSessionTabFromSnapshot'
  | 'removeCapturedStructuredSessionSavedTabs'
>

export type StructuredSessionSurface = {
  tableId: string | null
  presentation?: ReturnType<
    StructuredSessionSurfaceRuntime['captureStructuredAgentSessionPresentation']
  >
}

/** Capture actual presentation independently: a failed SHOW can leave Retry with no table row. */
export function captureStructuredSessionSurface(
  host: StructuredAgentSessionHost,
  sessionId: string,
  runtime?: StructuredSessionSurfaceRuntime
): StructuredSessionSurface | null {
  try {
    return {
      tableId: host.getSessionTabId(sessionId),
      ...(runtime
        ? { presentation: runtime.captureStructuredAgentSessionPresentation(sessionId) }
        : {})
    }
  } catch (error) {
    host.deps.logger.warn('reading the closing chat surface failed', {
      scope: 'tab-close-capture',
      sessionId,
      error
    })
    return null
  }
}

export function structuredSessionSurfaceIsCurrent(
  host: StructuredAgentSessionHost,
  sessionId: string,
  surface: StructuredSessionSurface | null,
  runtime?: StructuredSessionSurfaceRuntime,
  hidden = false
): boolean {
  if (!surface) {
    return false
  }
  try {
    if (host.getSessionTabId(sessionId) !== (hidden ? null : surface.tableId)) {
      return false
    }
    if (!surface.presentation) {
      return !runtime
    }
    if (!runtime) {
      return false
    }
    const raw = runtime.currentLocalStructuredSessionPresentation(sessionId)
    const captured = surface.presentation.raw
    return (
      raw === null ||
      (captured !== null && raw.worktreeId === captured.worktreeId && raw.tabId === captured.tabId)
    )
  } catch {
    return false
  }
}

/** Bookkeeping cannot invalidate native proof or reach a surface created after admission.
 *  `background`: the chat keeps working with no tab, so it stays open. */
export async function retireCapturedStructuredSessionSurface(
  host: StructuredAgentSessionHost,
  sessionId: string,
  surface: StructuredSessionSurface | null,
  runtime?: StructuredSessionSurfaceRuntime,
  background = false
): Promise<{ committed: boolean; error?: unknown }> {
  const current = (hidden = false) =>
    structuredSessionSurfaceIsCurrent(host, sessionId, surface, runtime, hidden)
  if (!current()) {
    return { committed: false }
  }
  let committed = false
  let failure: unknown
  const obsolete = new Error('Chat tab was replaced')
  try {
    await host.setSessionTabVisibility(sessionId, false, undefined, {
      deferHiddenNotice: true,
      ...(background ? { background } : {}),
      check: () => {
        if (!current()) {
          throw obsolete
        }
      }
    })
    committed = true
  } catch (error) {
    if (error === obsolete || !current()) {
      return { committed: false }
    }
    failure = error
    host.deps.logger.warn('recording a closed chat tab failed', {
      scope: 'tab-close-hide',
      sessionId,
      error
    })
  }
  if (!current(committed)) {
    return { committed: false }
  }
  const presentation = surface?.presentation
  try {
    if (presentation?.raw) {
      runtime?.retireStructuredAgentSessionTabFromSnapshot(
        sessionId,
        presentation.raw.tabId,
        presentation.raw.worktreeId
      )
    }
    if (committed && current(true)) {
      if (presentation) {
        runtime?.removeCapturedStructuredSessionSavedTabs(sessionId, presentation.saved)
      }
      host.notifySessionTabHidden?.(sessionId)
    }
  } catch (error) {
    host.deps.logger.warn('cleaning up a closed chat presentation failed', {
      scope: 'tab-close-presentation-cleanup',
      sessionId,
      error
    })
  }
  return { committed, ...(failure === undefined ? {} : { error: failure }) }
}

export function captureInstalledStructuredSessionSurface(
  sessionId: string,
  runtime: StructuredSessionSurfaceRuntime
): StructuredSessionSurface | null {
  const host = getStructuredAgentSessionHost()
  return host ? captureStructuredSessionSurface(host, sessionId, runtime) : null
}
