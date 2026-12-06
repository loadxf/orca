import { readChatPublishedArtifactsInWorker } from '../../foreign-sqlite-readers/foreign-sqlite-reader-spawn'
import type {
  ChatArtifactIndexState,
  ChatArtifactListing
} from '../../foreign-sqlite-readers/chat-published-artifacts-result'
import { journalDomainDatabasePath } from '../../native-chat/agent-session-journal/database/journal-host-database'
import { getProfileUserDataPath } from '../../orca-profiles/profile-storage-paths'

export type { ChatArtifactListing }

// The reader worker idles out between reads, so main keeps the scan's progress and hands it back.
let state: ChatArtifactIndexState | null = null
let inFlight: Promise<ChatArtifactListing[]> | null = null

async function readListing(dbPath: string): Promise<ChatArtifactListing[]> {
  const read = await readChatPublishedArtifactsInWorker(dbPath, state)
  if (!read) {
    return []
  }
  state = read.state
  return read.listing
}

/** Pages this computer's chats published with Claude's Artifact tool, newest first. The journal is
 *  read in the foreign SQLite reader worker, only from where the last read stopped. */
export function listChatPublishedArtifacts(
  dbPath: string = journalDomainDatabasePath(getProfileUserDataPath())
): Promise<ChatArtifactListing[]> {
  inFlight ??= readListing(dbPath).finally(() => {
    inFlight = null
  })
  return inFlight
}
