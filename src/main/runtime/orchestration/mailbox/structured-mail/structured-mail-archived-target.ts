// Resolve mailbox handles to an archived chat session when no live chat may receive their mail.
import { parseOrcaSessionAddress } from '../../../../../shared/agent-session/identity/orca-session-address'
import { ORCA_SESSION_ADDRESS_PREFIX } from '../../../../../shared/agent-session/identity/orca-session-address-prefix'
import {
  readAgentSessionRecordStore,
  resolveLineageRunningSession
} from '../../addressing/session-lineage/structured-session-lineage'
import type { OrchestrationDb } from '../../db/orchestration-db'
import { chatAssigneeSessionId } from '../../workers/lifecycle/chat-assignee'
import { handleLessCoordinatorSessionId } from '../routing/structured-session-mail-target'

export function archivedSessionInLineage(
  sessionId: string,
  isArchived: (sessionId: string) => boolean
): string | null {
  if (isArchived(sessionId)) {
    return sessionId
  }
  const store = readAgentSessionRecordStore()
  if (!store) {
    return null
  }
  const running = resolveLineageRunningSession(store, sessionId)
  return running.kind === 'here' && isArchived(running.sessionId) ? running.sessionId : null
}

/** Resolve a mailbox to its archived chat session when no live chat may receive its mail. */
export function resolveArchivedMailboxSession(
  mailboxHandle: string,
  db: OrchestrationDb | null,
  isArchived?: (sessionId: string) => boolean
): string | null {
  if (!isArchived) {
    return null
  }
  if (mailboxHandle.startsWith(ORCA_SESSION_ADDRESS_PREFIX)) {
    const sessionId = parseOrcaSessionAddress(mailboxHandle)
    return sessionId ? archivedSessionInLineage(sessionId, isArchived) : null
  }
  if (mailboxHandle.startsWith('run:')) {
    const run = db?.getRun?.(mailboxHandle.slice('run:'.length))
    const sessionId = run ? handleLessCoordinatorSessionId(run) : null
    return sessionId ? archivedSessionInLineage(sessionId, isArchived) : null
  }
  if (mailboxHandle.startsWith('dispatch:')) {
    const dispatch = db?.getDispatchContextById?.(mailboxHandle.slice('dispatch:'.length))
    if (
      !dispatch?.assignee_handle ||
      (dispatch.status !== 'pending' && dispatch.status !== 'dispatched')
    ) {
      return null
    }
    const sessionId = chatAssigneeSessionId(dispatch.assignee_handle)
    return sessionId ? archivedSessionInLineage(sessionId, isArchived) : null
  }
  return null
}
