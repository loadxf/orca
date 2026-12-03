// Plan 8.1: who leads a project and who reports to whom there, worked out the same way in the host
// and in the settings page. A bot's own default line applies unless the project overrides it.

/** A project's override for one bot: a bot on the project, or no one. Absent: the bot's default. */
export type ForkReportsToOverride = string | null

export type ForkHierarchyInput = {
  /** The project's assigned bots, in the order the project lists them. */
  botIds: readonly string[]
  leaderBotId: string | null
  overrides: Readonly<Record<string, ForkReportsToOverride>>
  /** Each bot's default "reports to", wherever it works. */
  defaults: Readonly<Record<string, string>>
}

/** Who reports to whom on one project; a bot absent from `reportsTo` reports to the owner. */
export type ForkHierarchy = {
  leaderBotId: string | null
  reportsTo: Record<string, string>
}

/** Each bot's line before loops are broken: its override, else its default, kept only when it names
 *  another bot on the project. The leader reports to the owner. */
export function hierarchyLines(input: ForkHierarchyInput): Record<string, string> {
  const onProject = new Set(input.botIds)
  const leader = input.leaderBotId !== null && onProject.has(input.leaderBotId)
  const lines: Record<string, string> = {}
  for (const botId of input.botIds) {
    if (leader && botId === input.leaderBotId) {
      continue
    }
    const target = botId in input.overrides ? input.overrides[botId] : input.defaults[botId]
    if (target && target !== botId && onProject.has(target)) {
      lines[botId] = target
    }
  }
  return lines
}

/** The bots on a loop, in order from the first bot that reaches one; null when there is none. */
export function hierarchyLoop(lines: Readonly<Record<string, string>>): string[] | null {
  for (const start of Object.keys(lines)) {
    const path: string[] = []
    let at: string | undefined = start
    while (at !== undefined && !path.includes(at)) {
      path.push(at)
      at = lines[at]
    }
    if (at !== undefined) {
      return path.slice(path.indexOf(at))
    }
  }
  return null
}

/** The project's hierarchy as it applies: a line that would close a loop (possible only through
 *  defaults set before the bots shared a project) is dropped, in the project's bot order. */
export function effectiveHierarchy(input: ForkHierarchyInput): ForkHierarchy {
  const lines = hierarchyLines(input)
  // Every loop, one line at a time: the line of its bot that comes first in the project's order.
  for (let loop = hierarchyLoop(lines); loop; loop = hierarchyLoop(lines)) {
    const on = loop
    const botId = input.botIds.find((id) => on.includes(id)) ?? on[0]!
    delete lines[botId]
  }
  const leader =
    input.leaderBotId !== null && input.botIds.includes(input.leaderBotId)
      ? input.leaderBotId
      : null
  return { leaderBotId: leader, reportsTo: lines }
}

/** The bots that report to this one. */
export function reportsOf(hierarchy: ForkHierarchy, botId: string): string[] {
  return Object.entries(hierarchy.reportsTo).flatMap(([id, to]) => (to === botId ? [id] : []))
}

export type ForkHierarchyNode = { botId: string; leader: boolean; reports: ForkHierarchyNode[] }

/** The hierarchy as a tree under the owner: the leader first, then every bot that reports to no bot. */
export function hierarchyTree(
  hierarchy: ForkHierarchy,
  botIds: readonly string[]
): ForkHierarchyNode[] {
  const node = (botId: string): ForkHierarchyNode => ({
    botId,
    leader: botId === hierarchy.leaderBotId,
    reports: reportsOf(hierarchy, botId).map(node)
  })
  const tops = botIds.filter((botId) => hierarchy.reportsTo[botId] === undefined)
  const leader = hierarchy.leaderBotId
  return (leader ? [leader, ...tops.filter((id) => id !== leader)] : tops).map(node)
}
