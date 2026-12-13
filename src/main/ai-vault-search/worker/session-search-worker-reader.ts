import SyncDatabase from '../../sqlite/sync-database'
import { SessionSearchEngine } from '../query/session-search-engine'
import { createSessionSearchService, type SessionSearchService } from '../session-search-service'

export type SessionSearchWorkerReader = {
  reader: SyncDatabase
  service: SessionSearchService
}

function closeReaderQuietly(db: SyncDatabase): void {
  try {
    db.close()
  } catch {
    // Ignore close errors while replacing or unwinding a reader connection.
  }
}

export function replaceSessionSearchWorkerReader(
  previous: SessionSearchWorkerReader | null,
  path: string,
  cutoff: number | null
): SessionSearchWorkerReader {
  if (previous) {
    closeReaderQuietly(previous.reader)
  }
  const reader = new SyncDatabase(path, { readonly: true, fileMustExist: true })
  try {
    const engine = new SessionSearchEngine(reader, { retentionCutoffMs: cutoff })
    reader.pragma('query_only = ON')
    const service = createSessionSearchService({
      engine,
      indexer: {
        status: () => {
          throw new Error('Reader has no indexer')
        },
        reconcile: async () => undefined
      }
    })
    return { reader, service }
  } catch (error) {
    closeReaderQuietly(reader)
    throw error
  }
}
