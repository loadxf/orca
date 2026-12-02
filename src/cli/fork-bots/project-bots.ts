// `orca project bots`: each project's assigned bots, leader and instructions, as the owner set them
// (plan 8, A38). Reading is open to bots; only the owner changes these.
import type { Project } from '../../shared/project/project-types'
import type { ForkBotsSettings } from '../../shared/fork-bots/fork-bots-settings-types'
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { callBots, type BotsListResult } from '../bots/bot'

type ProjectBots = {
  project: string
  id: string
  bots: string[]
  leader: string | null
  instructions: string
}

function describe(rows: readonly ProjectBots[]): string {
  if (rows.length === 0) {
    return 'No project has bots assigned.'
  }
  return rows
    .map((row) =>
      [
        `${row.project}  id: ${row.id}`,
        `  bots: ${row.bots.join(', ') || 'none'}${row.leader ? `; leader: ${row.leader}` : ''}`,
        ...(row.instructions ? [`  instructions: ${row.instructions}`] : [])
      ].join('\n')
    )
    .join('\n')
}

export const FORK_PROJECT_HANDLERS: Record<string, CommandHandler> = {
  'project bots': async ({ flags, client, json }) => {
    const only = getOptionalStringFlag(flags, 'project')?.toLowerCase()
    const [settings, projects, bots] = await Promise.all([
      callBots<ForkBotsSettings>(client, 'bots.fork.settings'),
      client.call<{ projects: Project[] }>('project.list'),
      callBots<BotsListResult>(client, 'bots.list')
    ])
    const nameOf = (botId: string) =>
      bots.result.bots.find((bot) => bot.id === botId)?.name ?? botId
    const rows = projects.result.projects
      .filter(
        (project) => !only || project.id === only || project.displayName.toLowerCase() === only
      )
      .flatMap((project): ProjectBots[] => {
        const set = settings.result.projects[project.id]
        return set
          ? [
              {
                project: project.displayName,
                id: project.id,
                bots: set.botIds.map(nameOf),
                leader: set.leaderBotId ? nameOf(set.leaderBotId) : null,
                instructions: set.instructions
              }
            ]
          : []
      })
    printResult({ ...settings, result: { projects: rows } }, json, (value) =>
      describe(value.projects)
    )
  }
}
