// Which computer bots' projects use (plan 6.1): a default, and each project's own choice among the
// computers it is set up on. Decision 29: bots run on this computer only, so the default names no
// other yet, and a project on another computer has no bots.
import {
  LOCAL_EXECUTION_HOST_ID,
  canonicalExecutionHostId,
  type ExecutionHostId
} from '../../shared/execution-host/execution-host'
import {
  effectiveProjectComputer,
  projectComputerRunsBots
} from '../../shared/fork-bots/fork-project-computer'
import type { ForkStore } from '../fork-store/fork-store'
import type { ProjectCatalog } from './bot-chat-projects'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { assertForkOwner } from './fork-owner-only'

const DEFAULT_COMPUTER_KIND = 'default-computer'
const DEFAULT_COMPUTER_KEY = 'default'
const PROJECT_COMPUTER_KIND = 'project-computer'

export const COMPUTER_NOT_AVAILABLE_FOR_BOTS = 'computer_not_available_for_bots'
export const COMPUTER_NOT_SET_UP_FOR_PROJECT = 'computer_not_set_up_for_project'

function storedHostId(value: unknown): ExecutionHostId | null {
  return typeof value === 'object' && value !== null && 'hostId' in value
    ? canonicalExecutionHostId(typeof value.hostId === 'string' ? value.hostId : null)
    : null
}

/** The default computer; this one until the owner names another (and with one computer, always). */
export function readDefaultComputer(store: ForkStore): ExecutionHostId {
  return (
    storedHostId(store.read(DEFAULT_COMPUTER_KIND, DEFAULT_COMPUTER_KEY)) ?? LOCAL_EXECUTION_HOST_ID
  )
}

export function setDefaultComputer(store: ForkStore, caller: ForkCaller, computer: string): void {
  assertForkOwner(caller, 'the default computer')
  const hostId = canonicalExecutionHostId(computer)
  if (hostId !== LOCAL_EXECUTION_HOST_ID) {
    throw new Error(
      `${COMPUTER_NOT_AVAILABLE_FOR_BOTS}: bots run on this computer only in this version.`
    )
  }
  store.write(DEFAULT_COMPUTER_KIND, DEFAULT_COMPUTER_KEY, { hostId })
  notifyForkBotsChanged()
}

/** The computers the project is set up on, each once. */
function projectSetupHostIds(catalog: ProjectCatalog, projectId: string): ExecutionHostId[] {
  return [
    ...new Set(
      catalog
        .getProjectHostSetups()
        .filter((setup) => setup.projectId === projectId)
        .map((setup) => setup.hostId)
    )
  ]
}

/** The computer the owner named for the project; null means the default. */
export function readProjectComputerChoice(
  store: ForkStore,
  projectId: string
): ExecutionHostId | null {
  return storedHostId(store.read(PROJECT_COMPUTER_KIND, projectId))
}

/** The computer the project's bots work on; null for a project set up nowhere. */
export function projectComputer(
  store: ForkStore,
  catalog: ProjectCatalog,
  projectId: string
): ExecutionHostId | null {
  return effectiveProjectComputer({
    chosen: readProjectComputerChoice(store, projectId),
    defaultComputer: readDefaultComputer(store),
    setupHostIds: projectSetupHostIds(catalog, projectId)
  })
}

/** Whether the project's bots can work here: its computer is this one. */
export function projectBotsRunHere(
  store: ForkStore,
  catalog: ProjectCatalog,
  projectId: string
): boolean {
  return projectComputerRunsBots(projectComputer(store, catalog, projectId))
}

export function setProjectComputer(
  store: ForkStore,
  catalog: ProjectCatalog,
  caller: ForkCaller,
  args: { projectId: string; computer: string | null }
): void {
  assertForkOwner(caller, "a project's computer")
  if (args.computer === null) {
    store.delete(PROJECT_COMPUTER_KIND, args.projectId)
  } else {
    const hostId = canonicalExecutionHostId(args.computer)
    if (!hostId || !projectSetupHostIds(catalog, args.projectId).includes(hostId)) {
      throw new Error(
        `${COMPUTER_NOT_SET_UP_FOR_PROJECT}: the project is not set up on that computer.`
      )
    }
    store.write(PROJECT_COMPUTER_KIND, args.projectId, { hostId }, args.projectId)
  }
  notifyForkBotsChanged()
}
