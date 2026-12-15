import type {
  Automation,
  AutomationUpdateInput
} from '../../../../shared/automations/automation-definition'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { AutomationOwnerPrecondition } from '../../../../shared/automations/ownership/automation-owner-precondition'
import { resolveAutomationWorkspaceHost } from '../../../../shared/automations/ownership/automation-workspace-pin'
import type { AutomationService } from '../../../automations/automation-service'
import {
  assertLocalWillyBusinessEffect,
  currentWillyBusinessEffect
} from '../../../fork-assistant/willy-effect-context'
import type { RuntimeStore } from '../../construction/runtime-store-contract'

export function assertLocalWillyAutomation(
  store: RuntimeStore,
  workspaceId: Automation['workspaceId'] | undefined,
  targetHost: string,
  contextHost?: string
): void {
  if (!currentWillyBusinessEffect()) {
    return
  }
  assertLocalWillyBusinessEffect(targetHost)
  if (contextHost) {
    assertLocalWillyBusinessEffect(contextHost)
  }
  const host = resolveAutomationWorkspaceHost(
    {
      folderWorkspaces: store.getFolderWorkspaces?.() ?? [],
      projectGroups: store.getProjectGroups?.() ?? [],
      repos: store.getRepos()
    },
    workspaceId ?? null
  )
  if (host.kind !== 'local' && host.kind !== 'unpinned') {
    throw new Error('Choose a schedule on this computer.')
  }
}

export function assertLocalWillyAutomationUpdate(
  store: RuntimeStore,
  latest: Automation,
  patch: AutomationUpdateInput,
  resolvedRepo: Repo | undefined
): void {
  assertLocalWillyAutomation(
    store,
    patch.workspaceId ?? latest.workspaceId,
    resolvedRepo ? getRepoExecutionHostId(resolvedRepo) : latest.executionTargetType,
    patch.runContext?.hostId ?? latest.runContext?.hostId
  )
}

export async function deleteRuntimeAutomation(
  store: RuntimeStore | null,
  show: () => Automation,
  expectedOwner?: AutomationOwnerPrecondition
): Promise<{ removed: boolean; id: string }> {
  if (!store?.deleteAutomation) {
    throw new Error('runtime_unavailable')
  }
  const automation = show()
  const { id } = automation
  assertLocalWillyAutomation(
    store,
    automation.workspaceId,
    automation.executionTargetType,
    automation.runContext?.hostId
  )
  store.deleteAutomation(id, expectedOwner ? { expectedOwner } : undefined)
  await store.flushPendingOrThrowAsync?.({ drainToStableGeneration: false })
  return { removed: true, id }
}

export async function runRuntimeAutomationNow(
  store: RuntimeStore | null,
  service: AutomationService | null,
  id: string,
  owner: {
    show(id: string): Automation
    assertOwner(
      id: string,
      expected: AutomationOwnerPrecondition | undefined,
      operation: 'execute'
    ): void
  },
  expectedOwner?: AutomationOwnerPrecondition
) {
  if (!service) {
    throw new Error('runtime_unavailable')
  }
  const { runAutomationNowFenced } =
    await import('../../../automations/dispatch/refused-manual-run')
  return runAutomationNowFenced({
    automationId: id,
    service,
    fence: () => {
      if (currentWillyBusinessEffect()) {
        if (!store) {
          throw new Error('runtime_unavailable')
        }
        const schedule = owner.show(id)
        assertLocalWillyAutomation(
          store,
          schedule.workspaceId,
          schedule.executionTargetType,
          schedule.runContext?.hostId
        )
      }
      owner.assertOwner(id, expectedOwner, 'execute')
    }
  })
}
