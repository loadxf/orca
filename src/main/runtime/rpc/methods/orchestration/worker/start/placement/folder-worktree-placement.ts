import { isFolderRepo } from '../../../../../../../../shared/repository/repo-kind'
import type { OrcaRuntimeService } from '../../../../../../orca-runtime'
import { OrchestrationError } from '../../../../../../orchestration/orchestration-error'
import { assertForkBotHomeStartAt } from '../../../../../../../fork-bots/fork-bot-home-files'
import type { ForkCaller } from '../../../../../../../fork-bots/fork-caller'
import {
  assistantTaskWorkspace,
  isHandedToAssistant
} from '../../../../../../../fork-assistant/assistant-task-workspace'
import { ASSISTANT_WORKER_HOME_ONLY } from '../../../../../../../fork-assistant/assistant-worker-fence'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../../../shared/execution-host/execution-host'

export async function assertOrchestrationWorktreeCreationSupported(args: {
  runtime: OrcaRuntimeService
  repoSelector: string
  existingPlacement: string
}): Promise<void> {
  if (!isFolderRepo(await args.runtime.showRepo(args.repoSelector))) {
    return
  }
  throw new OrchestrationError(
    'invalid_argument',
    `Folder projects cannot create orchestration worktrees; use ${args.existingPlacement}.`
  )
}

/** The existing workspace a worker reuses, or none once a new worktree's repo can host one. */
export async function resolveExistingWorkerWorkspace(
  runtime: OrcaRuntimeService,
  creationTarget: { repoSelector: string } | undefined,
  existingWorktree: string,
  /** Fork: who made the start; Orca's own starts have none. */
  forkCaller?: ForkCaller
): Promise<Awaited<ReturnType<OrcaRuntimeService['showManagedTerminalWorkspace']>> | undefined> {
  if (!creationTarget) {
    const scoped = assistantTaskWorkspace(forkCaller)
    const workspace = scoped
      ? await runtime.showManagedTerminalWorkspace(existingWorktree, LOCAL_EXECUTION_HOST_ID)
      : await runtime.showManagedTerminalWorkspace(existingWorktree)
    const handover = scoped?.handover
    if (
      handover &&
      (workspace.instanceId !== handover.instanceId ||
        !(await isHandedToAssistant(runtime, workspace.id, handover.instanceId, handover.folderId)))
    ) {
      throw new OrchestrationError('forbidden', ASSISTANT_WORKER_HOME_ONLY, {
        effectsApplied: false
      })
    }
    if (forkCaller) {
      assertForkBotHomeStartAt({ caller: undefined, runtime }, workspace.path, forkCaller)
    }
    return workspace
  }
  await assertOrchestrationWorktreeCreationSupported({
    runtime,
    repoSelector: creationTarget.repoSelector,
    existingPlacement: 'current or an exact existing folder workspace'
  })
  return undefined
}
