// Remote/paired/SSH/WSL host discovery for Get Status sweep unavailable-scope reporting.
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import {
  LOCAL_EXECUTION_HOST_ID,
  getRepoExecutionHostId,
  toRuntimeExecutionHostId,
  toSshExecutionHostId
} from '../../shared/execution-host/execution-host'
import { listEnvironments } from '../../shared/remote-runtime/host-store/runtime-environment-store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { listRegisteredSshTargets } from '../ssh/targets/ssh-target-registry'
import { getWslHostService } from '../wsl/host-lifecycle/wsl-host-service-instance'

export type RemoteHostScopeEntry = {
  hostId: string
  label: string
  kind: 'paired_server' | 'ssh_host' | 'wsl_host' | 'workspace_host'
}

export type RemoteHostScopeListing = {
  hosts: readonly RemoteHostScopeEntry[]
  unavailableReason?: string
}

function readDiscoverySource<T>(
  label: string,
  read: () => T,
  unavailableReasons: string[]
): T | null {
  try {
    return read()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    unavailableReasons.push(`${label} unavailable (${message})`)
    return null
  }
}

/** Enumerates configured paired/remote/SSH/WSL hosts outside this single-host local sweep store. */
export async function listConfiguredRemoteHosts(
  runtime: OrcaRuntimeService
): Promise<RemoteHostScopeListing> {
  const hostsById = new Map<string, RemoteHostScopeEntry>()
  const unavailableReasons: string[] = []

  try {
    const userDataPath = getAppEnvironment().getPath('userData')
    const environments = await listEnvironments(userDataPath)
    for (const env of environments) {
      const hostId = toRuntimeExecutionHostId(env.id)
      hostsById.set(hostId, {
        hostId,
        label: env.name || env.id,
        kind: 'paired_server'
      })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    unavailableReasons.push(`paired environments unavailable (${message})`)
  }

  const orcaStore = readDiscoverySource(
    'runtime store',
    () => runtime.requireStore(),
    unavailableReasons
  )

  const registeredSsh =
    readDiscoverySource(
      'registered SSH targets',
      () => listRegisteredSshTargets(),
      unavailableReasons
    ) ?? []
  const storedSsh =
    readDiscoverySource(
      'stored SSH targets',
      () => orcaStore?.getSshTargets?.() ?? [],
      unavailableReasons
    ) ?? []
  for (const target of [...registeredSsh, ...storedSsh]) {
    const hostId = toSshExecutionHostId(target.id)
    if (!hostsById.has(hostId)) {
      hostsById.set(hostId, {
        hostId,
        label: target.label || target.id,
        kind: 'ssh_host'
      })
    }
  }

  const wslStatuses =
    readDiscoverySource(
      'WSL hosts',
      () => getWslHostService()?.getStatuses() ?? [],
      unavailableReasons
    ) ?? []
  for (const status of wslStatuses) {
    const hostId = toRuntimeExecutionHostId(status.environmentId)
    if (!hostsById.has(hostId)) {
      hostsById.set(hostId, {
        hostId,
        label: status.distro || status.environmentId,
        kind: 'wsl_host'
      })
    }
  }

  const repos =
    readDiscoverySource('repos', () => orcaStore?.getRepos?.() ?? [], unavailableReasons) ?? []
  for (const repo of repos) {
    const hostId = getRepoExecutionHostId(repo)
    if (hostId !== LOCAL_EXECUTION_HOST_ID && !hostsById.has(hostId)) {
      hostsById.set(hostId, { hostId, label: hostId, kind: 'workspace_host' })
    }
  }

  const projectHostSetups =
    readDiscoverySource(
      'project host setups',
      () => orcaStore?.getProjectHostSetups?.() ?? [],
      unavailableReasons
    ) ?? []
  for (const setup of projectHostSetups) {
    if (setup.hostId !== LOCAL_EXECUTION_HOST_ID && !hostsById.has(setup.hostId)) {
      hostsById.set(setup.hostId, {
        hostId: setup.hostId,
        label: setup.hostId,
        kind: 'workspace_host'
      })
    }
  }

  return {
    hosts: [...hostsById.values()].sort((a, b) => a.hostId.localeCompare(b.hostId)),
    ...(unavailableReasons.length > 0 ? { unavailableReason: unavailableReasons.join('; ') } : {})
  }
}
