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

/** Whether a bot's own setting already lets in every bot assigned to the project. */
function sharesWithProject(sharing: ForkMemorySharing, projectId: string): boolean {
  return (
    sharing.mode === 'all' ||
    sharing.mode === 'project' ||
    (sharing.mode === 'chosen' && sharing.projects.includes(projectId))
  )
}

/** The project's memory shortcut (plan 6.2): the same per-bot settings, written for each assigned bot.
 *  On adds the project to a bot on "chosen" (one on "all bots" or "same project" already shares with
 *  the project's bots); off takes it out again. A bot on "no bots" is never opened (decision 26): it is
 *  listed in `closed` for the owner to open on its own page. */
export function planProjectMemoryShortcut(args: {
  projectId: string
  botIds: readonly string[]
  current: (botId: string) => ForkMemorySharing
  on: boolean
}): { plan: ForkMemorySharingPlan; closed: string[] } {
  const plan: ForkMemorySharingPlan = new Map()
  const closed: string[] = []
  for (const botId of args.botIds) {
    const sharing = args.current(botId)
    if (sharing.mode === 'none') {
      closed.push(botId)
    } else if (args.on && !sharesWithProject(sharing, args.projectId)) {
      plan.set(botId, { ...sharing, projects: [...sharing.projects, args.projectId] })
    } else if (!args.on && sharing.mode === 'chosen' && sharing.projects.includes(args.projectId)) {
      plan.set(botId, {
        ...sharing,
        projects: sharing.projects.filter((projectId) => projectId !== args.projectId)
      })
    }
  }
  return { plan, closed }
}

/** On when every assigned bot not on "no bots" lets in the project's bots. */
export function projectSharesMemory(args: {
  projectId: string
  botIds: readonly string[]
  current: (botId: string) => ForkMemorySharing
}): boolean {
  const open = args.botIds.filter((botId) => args.current(botId).mode !== 'none')
  return (
    open.length > 1 && open.every((botId) => sharesWithProject(args.current(botId), args.projectId))
  )
}
