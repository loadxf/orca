// Main remembers close-before-create because its layout-owning window has no local cancel tombstone; refuse pending creates or close them on arrival.

import {
  type AgentSessionWireRefusal,
  refuseUnclassified
} from '../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { getStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { RpcContext } from '../../../core'
import {
  type StructuredSessionSurface,
  closeCapturedStructuredSession
} from '../../../../agent-session/lifecycle/structured-agent-session-close'

// Per-launch ids prevent cross-create matches; cap entries whose create never arrives.
const MAX_CLOSED_BEFORE_CREATE = 256
const closedBeforeCreate = new Set<string>()
// Tabs a person closed before the create answered: the chat is made, but lands in the background.
const dismissedBeforeCreate = new Set<string>()
const createsUnderWay = new Map<string, number>()

function rememberBeforeCreate(closes: Set<string>, sessionId: string, hasRecord: boolean): void {
  // A create already committed, so this is an ordinary close unless one is under way.
  if (hasRecord && !createsUnderWay.has(sessionId)) {
    return
  }
  closes.add(sessionId)
  for (const oldest of closes) {
    if (closes.size <= MAX_CLOSED_BEFORE_CREATE) {
      break
    }
    closes.delete(oldest)
  }
}

/** A cancelled launch: its create is refused, or the chat it made is stopped. */
export function noteStructuredAgentSessionClose(sessionId: string, hasRecord: boolean): void {
  rememberBeforeCreate(closedBeforeCreate, sessionId, hasRecord)
}

/** A person closed the chat's tab: its create still runs, and the chat keeps working hidden. */
export function noteStructuredAgentSessionDismissal(sessionId: string, hasRecord: boolean): void {
  rememberBeforeCreate(dismissedBeforeCreate, sessionId, hasRecord)
}

export function structuredAgentSessionClosedBeforeCreate(sessionId: string): boolean {
  return closedBeforeCreate.has(sessionId)
}

/** The create publishes no tab: its launch was cancelled or its tab was closed meanwhile. */
export function structuredAgentSessionCreateWithholdsTab(sessionId: string): boolean {
  return closedBeforeCreate.has(sessionId) || dismissedBeforeCreate.has(sessionId)
}

export function structuredAgentSessionClosedBeforeCreateRefusal(): AgentSessionWireRefusal {
  return refuseUnclassified(
    'agent_session_operation_invalid',
    'The chat was closed before it was created.'
  )
}

/** Wraps `agentSession.create`: a close that arrived while it ran closes the chat it made, and a
 *  dismissal hides it with its agent still working. */
export function refusingStructuredAgentSessionCreatesClosedFirst<
  Params extends { envelope: { sessionId: string } },
  Result extends { ok: boolean }
>(
  create: (
    params: Params,
    ctx: RpcContext,
    capture?: (surface: StructuredSessionSurface) => void
  ) => Promise<Result>
): (
  params: Params,
  ctx: RpcContext
) => Promise<Result | { ok: false; refusal: AgentSessionWireRefusal }> {
  return async (params, ctx) => {
    const { sessionId } = params.envelope
    createsUnderWay.set(sessionId, (createsUnderWay.get(sessionId) ?? 0) + 1)
    let closedFirst = false
    let surface: StructuredSessionSurface | null = null
    try {
      const result = await create(params, ctx, (actual) => {
        surface = actual
      })
      closedFirst = closedBeforeCreate.has(sessionId)
      // The record stays on disk, as for any closed chat; the refusal only says the launch is off.
      return closedFirst
        ? { ok: false, refusal: structuredAgentSessionClosedBeforeCreateRefusal() }
        : result
    } catch (error) {
      closedFirst = closedBeforeCreate.has(sessionId)
      throw error
    } finally {
      const remaining = (createsUnderWay.get(sessionId) ?? 1) - 1
      if (remaining > 0) {
        createsUnderWay.set(sessionId, remaining)
      } else {
        createsUnderWay.delete(sessionId)
      }
      // Any answer, a refusal or a throw past commit included, may have left the chat made.
      if (closedFirst || dismissedBeforeCreate.has(sessionId)) {
        // Logged, not thrown: the client must still hear how its create ended.
        await closeCreatedChat(ctx, sessionId, surface, closedFirst).catch((error: unknown) =>
          console.warn(
            '[structured-agent-session] closing a chat closed before create failed',
            error
          )
        )
      }
    }
  }
}

/** Cancellation owns only the actual surface published by this create; a dismissal hides it. */
async function closeCreatedChat(
  ctx: RpcContext,
  sessionId: string,
  surface: StructuredSessionSurface | null,
  cancelsLaunch: boolean
): Promise<void> {
  const host = getStructuredAgentSessionHost()
  if (!host) {
    return
  }
  await closeCapturedStructuredSession(host, sessionId, 'user-close', surface, ctx.runtime, {
    cancelsLaunch
  })
}

export function resetStructuredAgentSessionClosesBeforeCreateForTests(): void {
  closedBeforeCreate.clear()
  dismissedBeforeCreate.clear()
  createsUnderWay.clear()
}
