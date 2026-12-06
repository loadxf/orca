import { isOrcaSessionId } from '../../../../../shared/agent-session/identity/orca-session-address'
import { canonicalOrcaSessionId } from '../../addressing/session-lineage/canonical-orca-session-id'
import { structuredWorkerProcessIncarnation } from './structured-worker-incarnation'
import {
  structuredWorkerIdentities,
  structuredWorkerIdentityFromRow,
  type StructuredWorkerIdentity
} from './structured-worker-identity'

/**
 * The worker a chat session runs (or ran) for, as `resolveStructuredWorkerIdentityForSession` finds
 * it but read-only: the durable row's identity is never registered, so a polled read (a listing, a
 * tab list, an auto-close poll) can't bring a released worker back.
 */
export function readStructuredWorkerIdentityForSession(
  sessionId: string,
  db:
    | {
        getWorkerTerminalResourceByProcessIncarnation(
          processIncarnation: string
        ): Parameters<typeof structuredWorkerIdentityFromRow>[0] | undefined
      }
    | null
    | undefined
): StructuredWorkerIdentity | null {
  const known = structuredWorkerIdentities.getBySessionId(sessionId)
  if (known) {
    return known
  }
  const root = isOrcaSessionId(sessionId) ? canonicalOrcaSessionId(sessionId) : sessionId
  const registered = root === sessionId ? null : structuredWorkerIdentities.getBySessionId(root)
  if (registered) {
    return registered
  }
  const row = db?.getWorkerTerminalResourceByProcessIncarnation(
    structuredWorkerProcessIncarnation(root)
  )
  return row ? structuredWorkerIdentityFromRow(row) : null
}
