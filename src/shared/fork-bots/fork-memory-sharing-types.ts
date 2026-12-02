/** Whom a bot shares its whole memory with (plan 9.1, decision 30). */
export type ForkMemorySharingMode = 'all' | 'chosen' | 'project' | 'none'

/** One bot's memory sharing, as the owner set it. */
export type ForkMemorySharing = {
  mode: ForkMemorySharingMode
  /** Bots chosen by name. Kept in sync both ways (plan 9.2); emptied by "no bots". */
  bots: string[]
  /** Projects chosen: their assigned bots, as assigned now. Read only in "chosen" mode. */
  projects: string[]
}

/** The plan's default: every bot shares with every bot (decision 14). */
export const DEFAULT_MEMORY_SHARING: ForkMemorySharing = { mode: 'all', bots: [], projects: [] }
