// The computers Orca knows (this one, paired servers, SSH hosts), named as the rest of the app names them.
import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import {
  getTranslatedExecutionHostLabel,
  translateHostDisplayLabel
} from '@/runtime/hosts/display/execution-host-label'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { buildExecutionHostRegistry } from '../../../../shared/execution-host/execution-host-registry'
import { getHostDisplayLabelOverrides } from '../../../../shared/execution-host/host-setting-overrides'
import {
  indexExecutionHostsById,
  pickerExecutionHosts
} from '../../../../shared/execution-host/managed-orcad-execution-host'

export type ForkComputer = {
  hostId: ExecutionHostId
  label: string
  /** Decision 29: bots run on this computer only in the first version. */
  runsBots: boolean
}

export type ForkComputers = {
  list: readonly ForkComputer[]
  labelOf: (hostId: ExecutionHostId) => string
}

export function useForkComputers(): ForkComputers {
  const t = useTranslate()
  const [runtimeEnvironments, sshTargetLabels, overrides] = useAppStore(
    useShallow((s) => [s.runtimeEnvironments, s.sshTargetLabels, s.settings?.hostSettingOverrides])
  )
  return useMemo(() => {
    const registry = pickerExecutionHosts(
      buildExecutionHostRegistry({
        repos: [],
        settings: null,
        hostSource: 'configured-only',
        sshTargetLabels,
        runtimeEnvironments,
        hostLabelOverrides: getHostDisplayLabelOverrides({ hostSettingOverrides: overrides })
      })
    )
    const list = registry.map((host): ForkComputer => ({
      hostId: host.id,
      label: translateHostDisplayLabel(host, t),
      runsBots: host.id === LOCAL_EXECUTION_HOST_ID
    }))
    const byId = indexExecutionHostsById(registry)
    const labelOf = (hostId: ExecutionHostId): string => {
      const host = byId.get(hostId)
      return host ? translateHostDisplayLabel(host, t) : getTranslatedExecutionHostLabel(hostId, t)
    }
    return { list, labelOf }
  }, [runtimeEnvironments, sshTargetLabels, overrides, t])
}
