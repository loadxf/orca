import type { ExecutionHostId } from '../execution-host/execution-host'

/** The fork's bots settings that only the owner changes, as the app reads them. */
export type ForkBotsSettings = {
  /** The computer bots' projects use unless a project names its own. First version: this one. */
  defaultComputer: ExecutionHostId
}
