import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import {
  automationProjectsRead,
  automationSetupsRead
} from '../../automations/automation-operations'
import { hostReadClient } from '../../query/host-read-client'
import { useSettingsHostRead, type SettingsHostRead } from '../../settings/use-settings-host-read'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'

/** A project set up on the computer itself, with every computer it is set up on. */
export type ForkLocalProject = {
  id: string
  displayName: string
  setupHostIds: ExecutionHostId[]
}

async function readLocalProjects(client: RpcClient): Promise<ForkLocalProject[]> {
  const reader = hostReadClient(client)
  const [projectsReply, setupsReply] = await Promise.all([
    automationProjectsRead.request(reader),
    automationSetupsRead.request(reader)
  ])
  const setups = automationSetupsRead.interpret(setupsReply).setups
  const hostsOf = (projectId: string) => [
    ...new Set(setups.filter((setup) => setup.projectId === projectId).map((setup) => setup.hostId))
  ]
  return automationProjectsRead
    .interpret(projectsReply)
    .projects.map(({ id, displayName }) => ({ id, displayName, setupHostIds: hostsOf(id) }))
    .filter((project) => project.setupHostIds.includes(LOCAL_EXECUTION_HOST_ID))
    .sort((left, right) => left.displayName.localeCompare(right.displayName))
}

/** The computer's own projects, by name, as the desktop's bot settings list them; read again with
 *  `reads` (reconnect, the route's reads) and on Retry. */
export function useForkLocalProjects(
  client: RpcClient | null,
  reads: string | number
): SettingsHostRead<ForkLocalProject[]> {
  return useSettingsHostRead(client, readLocalProjects, reads)
}
