import { getRepoExecutionHostId } from '../../../shared/execution-host/execution-host'
import type { ProjectGroup } from '../../../shared/project/groups/project-group-types'
import {
  assertLocalWillyBusinessEffect,
  currentWillyBusinessEffect
} from '../../fork-assistant/willy-effect-context'

export function assertGroupMutationHost(
  groups: readonly ProjectGroup[] | undefined,
  groupId: string | null | undefined
): void {
  if (groupId && currentWillyBusinessEffect()) {
    const group = groups?.find(({ id }) => id === groupId)
    assertLocalWillyBusinessEffect(group ? getRepoExecutionHostId(group) : '')
  }
}
