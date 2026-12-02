// Instructions every bot on a project receives when it works there (plan 6.2). Owner-only (decision
// 28): one bot must not rewrite what the project's other bots are told. Delivered per turn by B28.
import { MAX_PROJECT_INSTRUCTIONS_LENGTH } from '../../shared/fork-bots/fork-bots-settings-types'
import type { ForkStore } from '../fork-store/fork-store'
import type { ProjectCatalog } from './bot-chat-projects'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { projectBotsRunHere } from './fork-computers'
import { PROJECT_NOT_ON_THIS_COMPUTER } from './fork-project-bots'
import { assertForkOwner } from './fork-owner-only'

const PROJECT_INSTRUCTIONS_KIND = 'project-instructions'

export const PROJECT_INSTRUCTIONS_TOO_LONG = 'project_instructions_too_long'

/** The project's instructions as the owner wrote them; empty when none. */
export function readProjectInstructions(store: ForkStore, projectId: string): string {
  const value = store.read(PROJECT_INSTRUCTIONS_KIND, projectId)
  return typeof value === 'object' &&
    value !== null &&
    'text' in value &&
    typeof value.text === 'string'
    ? value.text
    : ''
}

export function setProjectInstructions(
  store: ForkStore,
  catalog: ProjectCatalog,
  caller: ForkCaller,
  args: { projectId: string; text: string }
): void {
  assertForkOwner(caller, "a project's instructions")
  if (args.text.trim() === '') {
    store.delete(PROJECT_INSTRUCTIONS_KIND, args.projectId)
    notifyForkBotsChanged()
    return
  }
  if (args.text.length > MAX_PROJECT_INSTRUCTIONS_LENGTH) {
    throw new Error(
      `${PROJECT_INSTRUCTIONS_TOO_LONG}: instructions hold at most ${MAX_PROJECT_INSTRUCTIONS_LENGTH} characters.`
    )
  }
  if (!projectBotsRunHere(store, catalog, args.projectId)) {
    throw new Error(`${PROJECT_NOT_ON_THIS_COMPUTER}: bots work only on projects on this computer.`)
  }
  store.write(PROJECT_INSTRUCTIONS_KIND, args.projectId, { text: args.text }, args.projectId)
  notifyForkBotsChanged()
}
