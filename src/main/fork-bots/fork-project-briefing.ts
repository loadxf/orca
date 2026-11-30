// Plan 8.2: a bot working in a chat filed under a project is told, with its next turn, the project's
// instructions and its place in the project's hierarchy. A chat's launch instructions are read only
// when its agent starts, so this rides Orca's per-turn context and is sent again whenever it changes.
import type { ForkStore } from '../fork-store/fork-store'
import { reportsOf } from '../../shared/fork-bots/fork-hierarchy'
import { readProjectInstructions } from './fork-project-instructions'
import { readAssignedBots, type ForkBotsHost } from './fork-project-bots'
import { readProjectHierarchy } from './fork-project-hierarchy'

const HAND_DOWN_RULE =
  'How to work with this project’s bots: hand work down to the bots that report to you, as an orchestration handoff or question to that bot, and report up to the bot you report to. When your owner is chatting with you directly, answer your owner.'

/** What a bot is told about the project its chat is filed under. */
export function forkProjectBriefing(
  store: ForkStore,
  host: ForkBotsHost,
  args: { projectId: string; botId: string }
): string {
  const project = host.getProjects().find((entry) => entry.id === args.projectId)
  const name = (botId: string): string =>
    host.getBots().find((bot) => bot.id === botId)?.name ?? botId
  const names = (botIds: readonly string[]): string => botIds.map(name).join(', ')
  const lines = [
    `[Orca: this chat is filed under the project "${project?.displayName ?? args.projectId}". This is your owner's setup for it now; it replaces any earlier project note in this chat.]`
  ]
  const instructions = readProjectInstructions(store, args.projectId)
  if (instructions) {
    lines.push(`Your owner's instructions for this project:\n${instructions}`)
  }
  if (!readAssignedBots(store, host, args.projectId).includes(args.botId)) {
    lines.push(
      'You are not one of this project’s assigned bots, so you have no place in its hierarchy and hand nothing to its bots. Answer your owner.'
    )
    return lines.join('\n\n')
  }
  const hierarchy = readProjectHierarchy(store, host, args.projectId)
  const leader = hierarchy.leaderBotId
  const reportsTo = hierarchy.reportsTo[args.botId]
  const reports = reportsOf(hierarchy, args.botId)
  lines.push(
    [
      leader === args.botId
        ? 'Leader: you. You report to your owner.'
        : `Leader: ${leader ? name(leader) : 'none'}. You report to ${reportsTo ? name(reportsTo) : 'your owner directly'}.`,
      reports.length > 0
        ? `Reporting to you: ${names(reports)}.`
        : 'No bot on this project reports to you.',
      HAND_DOWN_RULE
    ].join('\n')
  )
  return lines.join('\n\n')
}

/** Said once when a chat that had a project's note is no longer filed under it. */
export const FORK_PROJECT_UNFILED_NOTE =
  '[Orca: this chat is no longer filed under a project. Disregard the earlier project note in this chat.]'
