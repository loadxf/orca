import { useMemo } from 'react'
import { useAppStore } from '@/store'
import type { HostSectionRow } from '../../../../shared/sidebar-list/hosts/host-section-rows'
import type { WorktreeGroupBy } from '../../../../shared/sidebar-list/row-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { ProjectHostSetup } from '../../../../shared/project/project-types'
import type { BotChatProjectFiling } from '../../../../shared/fork-bots/bot-chat-project-types'
import { getProjectHostSetupForRepo } from '../../../../shared/project/host-setup/project-host-setup-lookup'
import {
  getRepoExecutionHostId,
  isLocalExecutionHost
} from '../../../../shared/execution-host/execution-host'
import { useBotChatProjectFilings } from './use-bot-chat-projects'
import { useBotChatProjectDrop } from './bot-chat-project-drop'
import type { ForkProjectChatsRow } from '../../../../shared/fork-bots/fork-project-chats-row-type'

/** Puts each expanded local project's filed chats right under its header, before its workspaces. */
export function withForkProjectChatRows(
  rows: readonly HostSectionRow[],
  input: {
    groupBy: WorktreeGroupBy
    collapsedGroups: ReadonlySet<string>
    setups: readonly ProjectHostSetup[]
    filingsByProject: ReadonlyMap<string, readonly BotChatProjectFiling[]>
  }
): HostSectionRow[] {
  if (input.groupBy !== 'repo' || input.filingsByProject.size === 0) {
    return [...rows]
  }
  const result: HostSectionRow[] = []
  for (const row of rows) {
    result.push(row)
    const repo: Repo | undefined = row.type === 'header' ? row.repo : undefined
    if (
      row.type !== 'header' ||
      !repo ||
      row.repeated ||
      input.collapsedGroups.has(row.collapseKey ?? row.key) ||
      !isLocalExecutionHost(getRepoExecutionHostId(repo))
    ) {
      continue
    }
    const projectId = getProjectHostSetupForRepo(input.setups, repo).projectId
    const filings = input.filingsByProject.get(projectId)
    if (filings && filings.length > 0) {
      const chats: ForkProjectChatsRow = {
        type: 'fork-project-chats',
        key: `fork-chats:${row.key}`,
        projectId,
        filings
      }
      result.push(chats)
    }
  }
  return result
}

export function useForkProjectChatRows(
  rows: readonly HostSectionRow[],
  groupBy: WorktreeGroupBy,
  collapsedGroups: ReadonlySet<string>
): HostSectionRow[] {
  // The project list owns the headers chats are dropped on.
  useBotChatProjectDrop()
  const filings = useBotChatProjectFilings()
  const setups = useAppStore((state) => state.projectHostSetups)
  const filingsByProject = useMemo(() => {
    const byProject = new Map<string, BotChatProjectFiling[]>()
    for (const filing of filings.values()) {
      const list = byProject.get(filing.projectId) ?? []
      list.push(filing)
      byProject.set(filing.projectId, list)
    }
    return byProject
  }, [filings])
  return useMemo(
    () => withForkProjectChatRows(rows, { groupBy, collapsedGroups, setups, filingsByProject }),
    [rows, groupBy, collapsedGroups, setups, filingsByProject]
  )
}
