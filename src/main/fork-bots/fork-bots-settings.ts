// The owner's fork bots settings in one read, for the app's settings pages.
import type {
  ForkBotsSettings,
  ForkProjectBotsSettings
} from '../../shared/fork-bots/fork-bots-settings-types'
import type { ForkStore } from '../fork-store/fork-store'
import { readDefaultComputer, readProjectComputerChoice } from './fork-computers'
import { readProjectBotIds, type ForkBotsHost } from './fork-project-bots'
import { readProjectInstructions } from './fork-project-instructions'

function readProjectBotsSettings(
  store: ForkStore,
  projectId: string,
  liveBots: ReadonlySet<string>
): ForkProjectBotsSettings {
  return {
    computer: readProjectComputerChoice(store, projectId),
    botIds: readProjectBotIds(store, projectId).filter((id) => liveBots.has(id)),
    instructions: readProjectInstructions(store, projectId)
  }
}

function isUnset(settings: ForkProjectBotsSettings): boolean {
  return settings.computer === null && settings.botIds.length === 0 && settings.instructions === ''
}

export function readForkBotsSettings(store: ForkStore, host: ForkBotsHost): ForkBotsSettings {
  const liveBots = new Set(host.getBots().map((bot) => bot.id))
  const projects: ForkBotsSettings['projects'] = {}
  for (const project of host.getProjects()) {
    const settings = readProjectBotsSettings(store, project.id, liveBots)
    if (!isUnset(settings)) {
      projects[project.id] = settings
    }
  }
  return { defaultComputer: readDefaultComputer(store), projects }
}
