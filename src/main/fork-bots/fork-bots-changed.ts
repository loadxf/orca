// One signal for every change to fork bots data (chat filings, project settings), pushed to the
// windows as `forkBots:changed` so each re-reads what it shows.
const listeners = new Set<() => void>()

export function onForkBotsChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function notifyForkBotsChanged(): void {
  for (const listener of listeners) {
    listener()
  }
}

const projectListeners = new Set<() => void>()

/** Orca's repos changed, so its projects may have (one removed, or its id moved). Only what follows
 *  the project list listens; the windows are not told, as nothing they read from the fork changed. */
export function onForkProjectsMayHaveChanged(listener: () => void): () => void {
  projectListeners.add(listener)
  return () => projectListeners.delete(listener)
}

export function notifyForkProjectsMayHaveChanged(): void {
  for (const listener of projectListeners) {
    listener()
  }
}
