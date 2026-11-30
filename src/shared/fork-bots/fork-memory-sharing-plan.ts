// What one bot's new memory sharing setting does to every bot's (plan 9.2), worked out the same way for
// the settings page's preview and for the save. Choosing a bot by name syncs both sides: the chosen bot
// gets this bot on its own list, and one on "no bots" becomes "chosen bots" with just this bot. Dropping a
// name drops it on both sides. Nothing else changes another bot's setting (decision 26).
import type { ForkMemorySharing } from './fork-memory-sharing-types'

/** Each bot whose setting changes, with its new setting; the bot being set comes first. */
export type ForkMemorySharingPlan = Map<string, ForkMemorySharing>

function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)]
}

export function planMemorySharingChange(args: {
  botId: string
  next: ForkMemorySharing
  /** A bot's current setting (the default when it has none). */
  current: (botId: string) => ForkMemorySharing
  /** The bots that exist now; a name for any other is dropped. */
  liveBots: readonly string[]
}): ForkMemorySharingPlan {
  const live = new Set(args.liveBots)
  const { mode } = args.next
  const own: ForkMemorySharing = {
    mode,
    bots:
      mode === 'none'
        ? []
        : unique(args.next.bots).filter((id) => id !== args.botId && live.has(id)),
    projects: mode === 'chosen' ? unique(args.next.projects) : []
  }
  const plan: ForkMemorySharingPlan = new Map([[args.botId, own]])
  const before = new Set(args.current(args.botId).bots)
  const after = new Set(own.bots)
  for (const id of own.bots) {
    if (before.has(id)) {
      continue
    }
    const other = args.current(id)
    if (!other.bots.includes(args.botId)) {
      plan.set(id, {
        ...other,
        mode: other.mode === 'none' ? 'chosen' : other.mode,
        bots: [...other.bots, args.botId]
      })
    }
  }
  for (const id of before) {
    if (after.has(id) || !live.has(id)) {
      continue
    }
    const other = args.current(id)
    if (other.bots.includes(args.botId)) {
      plan.set(id, { ...other, bots: other.bots.filter((entry) => entry !== args.botId) })
    }
  }
  return plan
}
