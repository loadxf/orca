import {
  guardedCloseLaneOptions,
  type StructuredAgentSessionCloseAdmit,
  type StructuredAgentSessionCloseLaneOptions
} from '../../../native-chat/agent-session-wire/termination/structured-agent-session-close-work'
import type { StructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { getStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { forkCallerTokens } from '../../../fork-bots/fork-caller-tokens'
import type { StructuredAgentSessionCloseCause } from '../../../native-chat/agent-session-wire/termination/structured-agent-session-host-lifetime'
import {
  observeStructuredSession,
  structuredSessionCloseSettled
} from '../../orchestration/terminal-authority/structured-sessions/structured-worker-authority'
import {
  captureInstalledStructuredSessionSurface,
  captureStructuredSessionSurface,
  retireCapturedStructuredSessionSurface,
  structuredSessionSurfaceIsCurrent,
  type StructuredSessionSurface,
  type StructuredSessionSurfaceRuntime
} from './structured-agent-session-surface'

export {
  captureInstalledStructuredSessionSurface,
  captureStructuredSessionSurface,
  retireCapturedStructuredSessionSurface,
  structuredSessionSurfaceIsCurrent,
  type StructuredSessionSurface,
  type StructuredSessionSurfaceRuntime
}

export type StructuredAgentSessionCloseOutcome = {
  stopped: boolean
  closeAttempted: boolean
  refusedByAdmission?: boolean
  reason?: string
  /** The close cut a start whose acquire had not returned: true once that start has ended and its
   *  exit is proven, false when it ended without that proof. */
  whenStartEnds?: Promise<boolean>
}

export type StructuredAgentSessionCloseOptions = StructuredAgentSessionCloseLaneOptions & {
  runtime?: StructuredSessionSurfaceRuntime
  surface?: StructuredSessionSurface | null
  afterClose?: () => void
  // Last word in the session lane before Stop.
  admitClose?: StructuredAgentSessionCloseAdmit
}

export async function closeStructuredAgentSessionChild(
  sessionId: string,
  options: StructuredAgentSessionCloseOptions = {}
): Promise<StructuredAgentSessionCloseOutcome> {
  const host = getStructuredAgentSessionHost()
  if (!host) {
    return {
      stopped: false,
      closeAttempted: false,
      reason: 'The structured agent-session host is not installed; no session was closed.'
    }
  }
  const surface =
    options.surface === undefined
      ? captureStructuredSessionSurface(host, sessionId, options.runtime)
      : options.surface
  const admitClose = options.admitClose
  const startingOrWindingDown = () =>
    host.reads.agentStarting(sessionId) || host.reads.startWindingDown(sessionId)
  const wasStarting = startingOrWindingDown()
  let admitted = admitClose === undefined
  let refused = false
  let postStopRefused = false
  let closeFailure: string | undefined
  try {
    await host.close(
      sessionId,
      'evict',
      admitClose
        ? async (work) => {
            admitted = await admitClose(work)
            refused = !admitted
            return admitted
          }
        : undefined,
      guardedCloseLaneOptions(
        options,
        () => admitted && !startingOrWindingDown() && structuredSessionCloseSettled(sessionId),
        () => {
          postStopRefused = true
        }
      )
    )
  } catch (error) {
    closeFailure = error instanceof Error ? error.message : String(error)
  } finally {
    // A refused close leaves the live worker's ownership and retry edges intact.
    if (admitted) {
      options.afterClose?.()
    }
  }
  if (
    admitted &&
    // A start may also have registered after that read, before this close's lane cut it.
    (wasStarting || startingOrWindingDown()) &&
    closeFailure === undefined &&
    !structuredSessionCloseSettled(sessionId)
  ) {
    // The aborted start refuses its late child, but an acquire may return long after: never wait on it.
    return {
      stopped: false,
      closeAttempted: true,
      reason: STARTING_AGENT_STOPPING_REASON,
      whenStartEnds: settleCancelledStart(host, sessionId, surface, options.runtime)
    }
  }
  const settled = admitted && structuredSessionCloseSettled(sessionId)
  if (settled) {
    // Retire surface (unless post-stop commit aborted to keep the chat wakeable) and revoke token even when closeFailure is surfaced.
    if (!postStopRefused) {
      await retireCapturedStructuredSessionSurface(host, sessionId, surface, options.runtime)
    }
    forkCallerTokens.revokeSession(sessionId)
  }
  if (closeFailure !== undefined || !settled || postStopRefused) {
    return {
      stopped: false,
      closeAttempted: true,
      ...((refused || postStopRefused) && closeFailure === undefined
        ? { refusedByAdmission: true }
        : {}),
      reason:
        closeFailure ??
        (postStopRefused
          ? 'The close commit was refused after the session stopped.'
          : observeStructuredSession(sessionId).reason) ??
        'The structured session is still attached after close.'
    }
  }
  return {
    stopped: true,
    closeAttempted: true,
    ...(wasStarting ? { reason: STARTING_AGENT_STOPPED_REASON } : {})
  }
}

export const STARTING_AGENT_STOPPED_REASON =
  'Its agent was still starting; Orca cancelled the start.'

export const STARTING_AGENT_STOPPING_REASON =
  'Its agent was still starting; Orca will close it as soon as it comes up.'

async function settleCancelledStart(
  host: StructuredAgentSessionHost,
  sessionId: string,
  surface: StructuredSessionSurface | null,
  runtime: StructuredSessionSurfaceRuntime | undefined
): Promise<boolean> {
  try {
    await host.reads.startAttemptsEnded(sessionId)
    if (!structuredSessionCloseSettled(sessionId)) {
      return false
    }
    await retireCapturedStructuredSessionSurface(host, sessionId, surface, runtime)
    return true
  } catch (error) {
    host.deps.logger.warn('settling a cancelled start failed', {
      scope: 'cancelled-start-close',
      sessionId,
      error
    })
    return false
  }
}

/** Tab closes and cancelled creates admit the captured surface first. A person closing a chat's
 *  tab only hides it: the chat keeps working in the background, reopened from chat history or
 *  its bot's Activity, and quit still stops it. Only `cancelsLaunch` stops a user close. */
export async function closeCapturedStructuredSession(
  host: StructuredAgentSessionHost,
  sessionId: string,
  cause: StructuredAgentSessionCloseCause,
  surface: StructuredSessionSurface | null,
  runtime: StructuredSessionSurfaceRuntime,
  { cancelsLaunch = false }: { cancelsLaunch?: boolean } = {}
): Promise<boolean> {
  if (surface && !structuredSessionSurfaceIsCurrent(host, sessionId, surface, runtime)) {
    return false
  }
  const keepRunning = cause === 'user-close' && !cancelsLaunch
  const result = await retireCapturedStructuredSessionSurface(
    host,
    sessionId,
    surface,
    runtime,
    keepRunning
  )
  if (
    surface &&
    !structuredSessionSurfaceIsCurrent(host, sessionId, surface, runtime, result.committed)
  ) {
    return false
  }
  if (!keepRunning) {
    await host.close(sessionId, cause)
  }
  return result.committed
}
