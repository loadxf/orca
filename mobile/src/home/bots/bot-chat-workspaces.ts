import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../src/shared/workspace/identity/workspace-scope'
import type { AgentListRow } from '../../agents/agent-list-rows'
import { botHomeWorktreeId } from '../../bots/host-bots-read'
import type { MobileHomeData } from '../use-mobile-home-data'
import { workerIdsByHome } from './home-bot-row-views'

/** Each paired computer's bot workspaces, as `${executionHost}\0${worktreeId}`, by paired host id. */
export type BotChatWorkspaces = ReadonlyMap<string, ReadonlySet<string>>

const workspaceKey = (executionHost: ExecutionHostId, worktreeId: string) =>
  `${executionHost}\0${worktreeId}`

/**
 * The workspaces Home's bot rows own: every bot's and group room's home, wherever it runs, and a
 * local bot's workers with everything under them (a relayed server's workers aren't in Home's read).
 */
export function botChatWorkspaces(
  data: Pick<MobileHomeData, 'bots' | 'worktreeInfo'>
): BotChatWorkspaces {
  const owned = new Map<string, Set<string>>()
  const lookups = new Map<string, (homeWorktreeId: string) => readonly string[]>()
  for (const row of data.bots.rows) {
    const ids = owned.get(row.pairedHostId) ?? new Set<string>()
    owned.set(row.pairedHostId, ids)
    const home =
      row.kind === 'bot'
        ? botHomeWorktreeId(row.bot)
        : folderWorkspaceKey(row.group.folderWorkspaceId)
    ids.add(workspaceKey(row.executionHost, home))
    if (row.kind !== 'bot' || row.executionHost !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    let lookup = lookups.get(row.pairedHostId)
    if (!lookup) {
      lookup = workerIdsByHome(data.worktreeInfo[row.pairedHostId])
      lookups.set(row.pairedHostId, lookup)
    }
    for (const id of lookup(home)) {
      ids.add(workspaceKey(LOCAL_EXECUTION_HOST_ID, id))
    }
  }
  return owned
}

/** A bot's or room's own chat or one of its workers': listed under the bot, never under a project. */
export function isBotChatRow(row: AgentListRow, owned: BotChatWorkspaces): boolean {
  return (
    row.entry.bot !== undefined ||
    owned
      .get(row.hostId)
      ?.has(
        workspaceKey(row.entry.executionHost ?? LOCAL_EXECUTION_HOST_ID, row.entry.worktreeId)
      ) === true
  )
}
