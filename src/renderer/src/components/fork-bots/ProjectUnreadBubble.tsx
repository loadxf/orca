// A project header's blue count of unread chats filed under it (fork-owned).
import type React from 'react'
import { useAppStore } from '@/store'
import type { Repo } from '../../../../shared/repository/repo-types'
import { getProjectHostSetupForRepo } from '../../../../shared/project/host-setup/project-host-setup-lookup'
import { isLocalExecutionHost } from '../../../../shared/execution-host/execution-host'
import { UnreadCountBubble } from './UnreadCountBubble'
import { useProjectUnreadChatCount } from './use-bot-unread-chat-count'

export function ProjectUnreadBubble({ repo }: { repo: Repo }): React.JSX.Element | null {
  const projectId = useAppStore((s) => {
    const setup = getProjectHostSetupForRepo(s.projectHostSetups, repo)
    return isLocalExecutionHost(setup.hostId) ? setup.projectId : null
  })
  return <UnreadCountBubble count={useProjectUnreadChatCount(projectId)} />
}
