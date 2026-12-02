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

// A closed profile's store is loaded for each carry and saved whole, so two carries into or out of
// the same file at once would each overwrite the other's records. Carries run one at a time.
let carrying: Promise<void> = Promise.resolve()

/**
 * Runs after Orca has transferred a project between profiles, before any relaunch. Orca's transfer
 * has already succeeded and a move must still relaunch, so a failure here is logged, not thrown.
 * The source copy is removed only once the target's is on disk, so a failure never loses data.
 */
export function carryForkProjectAfterTransfer(args: {
  userDataPath: string
  activeProfileId: string
  result: TransferOrcaProfileProjectResult
}): Promise<void> {
  carrying = carrying.then(() =>
    carryForkProject(args).catch((error: unknown) => {
      console.error(
        '[fork-store] Project transferred, but its bots data stayed in the source profile.',
        error
      )
    })
  )
  return carrying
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
  const sourceProject = source.projectOfRepo(result.sourceRepoId)
  if (!sourceProject) {
    return
  }
  const target = await forkStoreOfProfile(result.targetProfileId, activeProfileId, userDataPath)
  copyForkProjectRecords(source, target, sourceProject.id, result.targetProjectId)
  // A closed target has not seen the project yet; a later transfer out of it finds it by this.
  target.noteProject({
    ...sourceProject,
    id: result.targetProjectId,
    sourceRepoIds: [result.targetRepoId]
  })
  await target.flush()
  if (result.mode === 'move') {
    removeForkProjectRecords(source, sourceProject.id)
    await source.flush()
  }
}
