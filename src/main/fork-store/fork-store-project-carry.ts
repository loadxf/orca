import type { TransferOrcaProfileProjectResult } from '../../shared/orca-profiles/orca-profiles'
import { getActiveForkStore, loadForkStore, type ForkStore } from './fork-store'

/** Writes a project's fork records into another store under the project's id there. */
export function copyForkProjectRecords(
  source: ForkStore,
  target: ForkStore,
  sourceProjectId: string,
  targetProjectId: string
): number {
  const records = source.listForProject(sourceProjectId)
  for (const record of records) {
    const key = record.key === sourceProjectId ? targetProjectId : record.key
    target.write(record.kind, key, record.value, targetProjectId)
  }
  return records.length
}

export function removeForkProjectRecords(store: ForkStore, projectId: string): void {
  for (const record of store.listForProject(projectId)) {
    store.delete(record.kind, record.key)
  }
}

async function forkStoreOfProfile(
  profileId: string,
  activeProfileId: string,
  userDataPath: string
): Promise<ForkStore> {
  return profileId === activeProfileId
    ? getActiveForkStore()
    : await loadForkStore(profileId, userDataPath)
}

/**
 * Runs after Orca has transferred a project between profiles, before any relaunch. Orca's transfer
 * has already succeeded and a move must still relaunch, so a failure here is logged, not thrown.
 * The source copy is removed only once the target's is on disk, so a failure never loses data.
 */
export async function carryForkProjectAfterTransfer(args: {
  userDataPath: string
  activeProfileId: string
  result: TransferOrcaProfileProjectResult
}): Promise<void> {
  try {
    await carryForkProject(args)
  } catch (error) {
    console.error(
      '[fork-store] Project transferred, but its bots data stayed in the source profile.',
      error
    )
  }
}

async function carryForkProject(args: {
  userDataPath: string
  activeProfileId: string
  result: TransferOrcaProfileProjectResult
}): Promise<void> {
  const { userDataPath, activeProfileId, result } = args
  if (result.status !== 'transferred' || !result.targetProjectId) {
    return
  }
  const source = await forkStoreOfProfile(result.sourceProfileId, activeProfileId, userDataPath)
  const sourceProjectId = source.projectIdOfRepo(result.sourceRepoId)
  if (!sourceProjectId) {
    return
  }
  const target = await forkStoreOfProfile(result.targetProfileId, activeProfileId, userDataPath)
  copyForkProjectRecords(source, target, sourceProjectId, result.targetProjectId)
  await target.flush()
  if (result.mode === 'move') {
    removeForkProjectRecords(source, sourceProjectId)
    await source.flush()
  }
}
