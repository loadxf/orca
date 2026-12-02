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
