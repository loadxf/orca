import { useMemo, type ComponentProps } from 'react'
import { FolderKanban } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { useForkChatComposerContext } from '@/components/fork-bots/ForkChatComposerContext'
import { useForkBotsSettings } from '@/components/fork-bots/use-fork-bots-settings'
import { useBotChatProjectFilings } from '@/components/fork-bots/use-bot-chat-projects'
import { createNativeChatComposerWorkspaceSelector } from './native-chat-composer-workspace'
import {
  chatAgentUsageSlot,
  chatUsageSummary
} from '../../../../../../shared/fork-bots/chat-usage-summary'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'
import { NativeChatComposerWorkspace } from './NativeChatComposerWorkspace'

function useFiledChatProjectName(): string | undefined {
  const chat = useForkChatComposerContext()
  const forkSettings = useForkBotsSettings()
  const filings = useBotChatProjectFilings()
  const sessionId = chat?.sessionId
  const filedProjectId = sessionId
    ? (filings.get(sessionId)?.projectId ?? forkSettings?.chatProjects?.[sessionId])
    : undefined
  return useAppStore((state) =>
    filedProjectId
      ? state.projects.find((project) => project.id === filedProjectId)?.displayName
      : undefined
  )
}

/** The chat's provider usage on this computer; a chat on another host has its own, unread here. */
function useChatUsageSummary(): { provider: string; summary: string } | null {
  const chat = useForkChatComposerContext()
  const slot = chat?.target.kind === 'local' ? chatAgentUsageSlot(chat.agent) : null
  const summary = useAppStore((state) => (slot ? chatUsageSummary(state.rateLimits[slot]) : null))
  return chat && summary ? { provider: formatAgentTypeLabel(chat.agent), summary } : null
}

function NativeChatComposerProjectLine(
  props: ComponentProps<typeof NativeChatComposerWorkspace> & { filedProjectName?: string }
): React.JSX.Element | null {
  const t = useTranslate()
  const { worktreeId, runtimeEnvironmentId } = props.structuredTransport ?? {}
  const creationId = props.pendingCreationId ?? props.structuredTransport?.pendingCreationId
  const hasTransport = props.structuredTransport !== undefined
  const selector = useMemo(
    () =>
      createNativeChatComposerWorkspaceSelector(
        props.terminalTabId,
        hasTransport
          ? { worktreeId, runtimeEnvironmentId: runtimeEnvironmentId ?? null }
          : undefined,
        creationId
      ),
    [props.terminalTabId, worktreeId, runtimeEnvironmentId, hasTransport, creationId]
  )
  const { projectName, checkout } = useAppStore(useShallow(selector))
  const label = props.filedProjectName ?? projectName ?? checkout
  const usage = useChatUsageSummary()
  if (!label && !usage) {
    return null
  }
  return (
    <div
      data-composer-project=""
      className="mt-1 flex h-5 shrink-0 min-w-0 items-center gap-1 px-3 text-2xs text-chat-foreground-faint"
    >
      {label ? (
        <>
          <FolderKanban className="size-3 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">
            {t('fork.composer.projectLabel', 'Project: {{name}}', { name: label })}
          </span>
        </>
      ) : null}
      {usage ? (
        <span data-composer-usage="" className="shrink-0 tabular-nums">
          {label ? '· ' : ''}
          {t('fork.composer.usageLabel', '{{provider}} usage {{summary}}', usage)}
        </span>
      ) : null}
    </div>
  )
}

export function NativeChatComposerDetails(
  props: ComponentProps<typeof NativeChatComposerWorkspace>
): React.JSX.Element | null {
  const shown = useAppStore((state) => state.settings?.nativeChatComposerDetails === true)
  const filedProjectName = useFiledChatProjectName()
  return shown ? (
    <NativeChatComposerWorkspace {...props} filedProjectName={filedProjectName} />
  ) : (
    <NativeChatComposerProjectLine {...props} filedProjectName={filedProjectName} />
  )
}
