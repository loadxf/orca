// The owner's fork bots settings in one read, for the app's settings pages.
import type {
  ForkBotsSettings,
  ForkProjectBotsSettings
} from '../../shared/fork-bots/fork-bots-settings-types'
import type { ForkStore } from '../fork-store/fork-store'
import type { ProjectCatalog } from './bot-chat-projects'
import { readDefaultComputer, readProjectComputerChoice } from './fork-computers'

function readProjectBotsSettings(store: ForkStore, projectId: string): ForkProjectBotsSettings {
  return { computer: readProjectComputerChoice(store, projectId) }
}

function isUnset(settings: ForkProjectBotsSettings): boolean {
  return settings.computer === null
}

export function readForkBotsSettings(store: ForkStore, catalog: ProjectCatalog): ForkBotsSettings {
  const projects: ForkBotsSettings['projects'] = {}
  for (const project of catalog.getProjects()) {
    const settings = readProjectBotsSettings(store, project.id)
    if (!isUnset(settings)) {
      projects[project.id] = settings
    }
  }
  return { defaultComputer: readDefaultComputer(store), projects }
}
