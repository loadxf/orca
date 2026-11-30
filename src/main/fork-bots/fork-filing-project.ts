// The project a bot names to file its chat under, by id or by name (any case). Two projects can share
// a name (plan 6.3): the command refuses and lists them, so the bot asks its owner which.
import type { Project } from '../../shared/project/project-types'
import type { ForkStore } from '../fork-store/fork-store'
import { isLocalProject, type ProjectCatalog } from './bot-chat-projects'
import { projectBotsRunHere } from './fork-computers'
import { PROJECT_NOT_ON_THIS_COMPUTER } from './fork-project-bots'

export const PROJECT_NOT_FOUND = 'project_not_found'
export const PROJECT_NAME_AMBIGUOUS = 'project_name_ambiguous'

const listed = (projects: readonly Project[]): string =>
  projects.map((project) => `"${project.displayName}" (id ${project.id})`).join(', ')

export function filingProject(store: ForkStore, catalog: ProjectCatalog, named: string): Project {
  const projects = catalog.getProjects()
  const wanted = named.trim().toLowerCase()
  const byId = projects.find((project) => project.id === named.trim())
  const matches = byId
    ? [byId]
    : projects.filter((project) => project.displayName.trim().toLowerCase() === wanted)
  if (matches.length > 1) {
    throw new Error(
      `${PROJECT_NAME_AMBIGUOUS}: ${matches.length} projects are named "${named}": ${listed(matches)}. Ask your owner which one, then run this again with --project <its id>.`
    )
  }
  const [project] = matches
  if (!project) {
    const local = projects.filter((entry) => isLocalProject(catalog, entry.id))
    throw new Error(
      `${PROJECT_NOT_FOUND}: no project is named "${named}". Projects on this computer: ${local.length ? listed(local) : 'none'}.`
    )
  }
  if (!isLocalProject(catalog, project.id) || !projectBotsRunHere(store, catalog, project.id)) {
    throw new Error(
      `${PROJECT_NOT_ON_THIS_COMPUTER}: "${project.displayName}" is not on this computer, and bots file chats only under projects here.`
    )
  }
  return project
}
