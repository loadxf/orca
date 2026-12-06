import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import type { AgentListRow } from '../../agents/agent-list-rows'
import { botHomeWorktreeId } from '../../bots/host-bots-read'
import { workerIdsByHome } from '../bots/home-bot-row-views'
import type { MobileHomeData } from '../use-mobile-home-data'

/** Chats that wait on the owner outside every bot: a bot's own chats and its workers' already count
 *  in its row's Needs you, so they are listed and counted there once. */
export function needsMeChats(
  data: Pick<MobileHomeData, 'agentsNeedingYou' | 'bots' | 'worktreeInfo'>
): AgentListRow[] {
  const workers = new Map<string, Set<string>>()
  const lookups = new Map<string, (homeWorktreeId: string) => readonly string[]>()
  for (const row of data.bots.rows) {
    // A relayed server's bots run their workers there, where Home's read doesn't list them.
    if (row.kind !== 'bot' || row.executionHost !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    let lookup = lookups.get(row.pairedHostId)
    if (!lookup) {
      lookup = workerIdsByHome(data.worktreeInfo[row.pairedHostId])
      lookups.set(row.pairedHostId, lookup)
    }
    const ids = workers.get(row.pairedHostId) ?? new Set<string>()
    for (const id of lookup(botHomeWorktreeId(row.bot))) {
      ids.add(id)
    }
    workers.set(row.pairedHostId, ids)
  }
  return data.agentsNeedingYou.filter(
    (row) => row.entry.bot === undefined && !workers.get(row.hostId)?.has(row.entry.worktreeId)
  )
}
