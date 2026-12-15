import type Database from '../../sqlite/sync-database'
import type { JournalDomainImport } from './journal-domain-import'
import * as LegacySource from './database/journal-legacy-source'

/** Preserve empty saved epochs independently of legacy-source retirement. */
export function prepareEmptyConversion(
  source: Database.Database,
  sessionId: string
): JournalDomainImport | null {
  const session = source
    .prepare('SELECT workspace_id,epoch FROM journal_sessions WHERE session_id=?')
    .get(sessionId)
  if (!session) {
    return null
  }
  const content = [
    'SELECT 1 FROM journal_rows WHERE session_id=? LIMIT 1',
    'SELECT 1 FROM queued_messages WHERE session_id=? LIMIT 1',
    'SELECT 1 FROM journal_outcome_epochs WHERE session_id=? LIMIT 1'
  ]
  if (content.some((query) => source.prepare(query).get(sessionId))) {
    return null
  }
  return {
    sessionId,
    workspaceId: String(session.workspace_id),
    epoch: String(session.epoch),
    sourceRevision: LegacySource.journalLegacyChatRevision(source, sessionId),
    head: {
      lastSequence: 0,
      highestFence: 0,
      contextBoundary: 0,
      lastActivityAt: 0,
      derivedTurnItemId: null,
      historyOrigin: null,
      queueFailureBoundary: 0,
      queuePauseMarks: { latestStop: null, resumedSequence: 0, reopenedSequence: 0 }
    },
    pages: (function* () {
      yield* []
    })()
  }
}
