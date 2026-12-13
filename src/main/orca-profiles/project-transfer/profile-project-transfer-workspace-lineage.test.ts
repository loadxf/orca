import { describe, expect, it } from 'vitest'
import { getDefaultPersistedState } from '../../../shared/orca-profiles/constants'
import type { Repo } from '../../../shared/repository/repo-types'
import {
  folderWorkspaceKey,
  worktreeWorkspaceKey
} from '../../../shared/workspace/identity/workspace-scope'
import type { WorkspaceLineage } from '../../../shared/worktree/lineage-types'
import { removeSourceRepo } from './profile-project-source-removal'
import {
  applyPayloadToTarget,
  createTargetRepo,
  createTransferPayload
} from './profile-project-transfer-payload'

function makeRepo(id: string, path: string): Repo {
  return {
    id,
    path,
    displayName: id,
    badgeColor: '#3b82f6',
    addedAt: 1000
  }
}

function makeLineage(
  childWorkspaceKey: WorkspaceLineage['childWorkspaceKey'],
  parentWorkspaceKey: WorkspaceLineage['parentWorkspaceKey']
): WorkspaceLineage {
  return {
    childWorkspaceKey,
    childInstanceId: `inst-${childWorkspaceKey}`,
    parentWorkspaceKey,
    parentInstanceId: `inst-${parentWorkspaceKey}`,
    origin: 'manual',
    capture: { source: 'manual-action', confidence: 'explicit' },
    createdAt: 2000
  }
}

describe('profile project transfer workspace lineage', () => {
  it('preserves workspaceLineageByChildKey when moving a repo with unchanged id', () => {
    const repo1 = makeRepo('repo-1', '/tmp/repo-1')
    const repo2 = makeRepo('repo-2', '/tmp/repo-2')
    const wtChild = worktreeWorkspaceKey('repo-1::/tmp/repo-1-child')
    const wtParent = worktreeWorkspaceKey('repo-1::/tmp/repo-1-parent')
    const wtUnderFolder = worktreeWorkspaceKey('repo-1::/tmp/repo-1-under-folder')
    const folderParent = folderWorkspaceKey('folder-parent')
    const folderUnderWt = folderWorkspaceKey('folder-under-wt')
    const otherRepoChild = worktreeWorkspaceKey('repo-2::/tmp/repo-2-child')
    const otherRepoParent = worktreeWorkspaceKey('repo-2::/tmp/repo-2-parent')
    const folderOnlyChild = folderWorkspaceKey('folder-a')
    const folderOnlyParent = folderWorkspaceKey('folder-b')
    const existingTargetChild = worktreeWorkspaceKey('repo-target::/tmp/target-child')
    const existingTargetParent = worktreeWorkspaceKey('repo-target::/tmp/target-parent')

    const sourceState = getDefaultPersistedState('/tmp/home')
    sourceState.repos = [repo1, repo2]
    sourceState.workspaceLineageByChildKey = {
      [wtChild]: makeLineage(wtChild, wtParent),
      [wtUnderFolder]: makeLineage(wtUnderFolder, folderParent),
      [folderUnderWt]: makeLineage(folderUnderWt, wtParent),
      [otherRepoChild]: makeLineage(otherRepoChild, otherRepoParent),
      [folderOnlyChild]: makeLineage(folderOnlyChild, folderOnlyParent)
    }

    const targetState = getDefaultPersistedState('/tmp/home')
    targetState.workspaceLineageByChildKey = {
      [existingTargetChild]: makeLineage(existingTargetChild, existingTargetParent)
    }

    const targetRepo = createTargetRepo(repo1, targetState, false)
    expect(targetRepo.id).toBe('repo-1')

    const payload = createTransferPayload({
      sourceState,
      sourceRepo: repo1,
      targetRepo,
      includeSessions: true
    })

    expect(payload.workspaceLineageByChildKey).toEqual({
      [wtChild]: makeLineage(wtChild, wtParent),
      [wtUnderFolder]: makeLineage(wtUnderFolder, folderParent),
      [folderUnderWt]: makeLineage(folderUnderWt, wtParent)
    })

    const targetAfter = applyPayloadToTarget(targetState, payload)
    const sourceAfter = removeSourceRepo(sourceState, repo1.id)

    expect(targetAfter.workspaceLineageByChildKey).toEqual({
      [existingTargetChild]: makeLineage(existingTargetChild, existingTargetParent),
      [wtChild]: makeLineage(wtChild, wtParent),
      [wtUnderFolder]: makeLineage(wtUnderFolder, folderParent),
      [folderUnderWt]: makeLineage(folderUnderWt, wtParent)
    })
    expect(sourceAfter.workspaceLineageByChildKey).toEqual({
      [otherRepoChild]: makeLineage(otherRepoChild, otherRepoParent),
      [folderOnlyChild]: makeLineage(folderOnlyChild, folderOnlyParent)
    })

    // Ensure payload entries are cloned and isolated from sourceState.
    payload.workspaceLineageByChildKey[wtChild].taskId = 'mutated'
    expect(sourceState.workspaceLineageByChildKey[wtChild].taskId).toBeUndefined()
  })

  it('rekeys repo worktree keys while keeping non-repo keys untouched on copy transfer', () => {
    const repo1 = makeRepo('repo-1', '/tmp/repo-1')
    const repo2 = makeRepo('repo-2', '/tmp/repo-2')
    const wtChild = worktreeWorkspaceKey('repo-1::/tmp/repo-1-child')
    const wtParent = worktreeWorkspaceKey('repo-1::/tmp/repo-1-parent')
    const wtUnderFolder = worktreeWorkspaceKey('repo-1::/tmp/repo-1-under-folder')
    const folderParent = folderWorkspaceKey('folder-parent')
    const folderUnderWt = folderWorkspaceKey('folder-under-wt')
    const otherRepoChild = worktreeWorkspaceKey('repo-2::/tmp/repo-2-child')
    const otherRepoParent = worktreeWorkspaceKey('repo-2::/tmp/repo-2-parent')

    const sourceState = getDefaultPersistedState('/tmp/home')
    sourceState.repos = [repo1, repo2]
    sourceState.workspaceLineageByChildKey = {
      [wtChild]: makeLineage(wtChild, wtParent),
      [wtUnderFolder]: makeLineage(wtUnderFolder, folderParent),
      [folderUnderWt]: makeLineage(folderUnderWt, wtParent),
      [otherRepoChild]: makeLineage(otherRepoChild, otherRepoParent)
    }

    const targetState = getDefaultPersistedState('/tmp/home')
    const targetRepo = createTargetRepo(repo1, targetState, true)
    expect(targetRepo.id).not.toBe('repo-1')

    const payload = createTransferPayload({
      sourceState,
      sourceRepo: repo1,
      targetRepo,
      includeSessions: false
    })

    const rekeyedChild = worktreeWorkspaceKey(`${targetRepo.id}::/tmp/repo-1-child`)
    const rekeyedParent = worktreeWorkspaceKey(`${targetRepo.id}::/tmp/repo-1-parent`)
    const rekeyedUnderFolder = worktreeWorkspaceKey(`${targetRepo.id}::/tmp/repo-1-under-folder`)

    expect(payload.workspaceLineageByChildKey).toEqual({
      [rekeyedChild]: {
        ...makeLineage(wtChild, wtParent),
        childWorkspaceKey: rekeyedChild,
        parentWorkspaceKey: rekeyedParent
      },
      [rekeyedUnderFolder]: {
        ...makeLineage(wtUnderFolder, folderParent),
        childWorkspaceKey: rekeyedUnderFolder,
        parentWorkspaceKey: folderParent
      },
      [folderUnderWt]: {
        ...makeLineage(folderUnderWt, wtParent),
        childWorkspaceKey: folderUnderWt,
        parentWorkspaceKey: rekeyedParent
      }
    })
  })
})
