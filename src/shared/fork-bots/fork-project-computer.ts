import { LOCAL_EXECUTION_HOST_ID, type ExecutionHostId } from '../execution-host/execution-host'

/**
 * The computer a project's bots work on (plan 6.1): the one the project names, else the default,
 * among the computers the project is set up on. A project set up only elsewhere is on one of those;
 * null when it is set up nowhere.
 */
export function effectiveProjectComputer(args: {
  chosen: ExecutionHostId | null
  defaultComputer: ExecutionHostId
  setupHostIds: readonly ExecutionHostId[]
}): ExecutionHostId | null {
  const { chosen, defaultComputer, setupHostIds } = args
  if (chosen && setupHostIds.includes(chosen)) {
    return chosen
  }
  if (setupHostIds.includes(defaultComputer)) {
    return defaultComputer
  }
  return setupHostIds[0] ?? null
}

/** Decision 29: bots, and so a project's Bots settings, work only for projects on this computer. */
export function projectComputerRunsBots(computer: ExecutionHostId | null): boolean {
  return computer === LOCAL_EXECUTION_HOST_ID
}
