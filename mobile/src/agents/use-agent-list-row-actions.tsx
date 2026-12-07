import { ArrowUpRight, Bot, Copy, Eye, EyeOff, Folder, X } from 'lucide-react-native'
import { useCallback, useMemo } from 'react'
import { Alert } from 'react-native'
import type { ActionSheetAction } from '../components/sheets/ActionSheetModal'
import { TransientToast, useTransientToast } from '../components/feedback/TransientToast'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useClipboardWriter } from '../platform/clipboard/clipboard'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import type { MobileSessionRouteParams } from '../session/mobile-session-route'
import type { HostProfile } from '../host-catalog/host-profile'
import {
  agentListRowCondition,
  isWorkerAgent,
  type AgentActivityChange,
  type AgentListRow
} from './agent-list-rows'
import type { AgentListRowHandlers } from './MobileAgentListRows'
import type { AgentActivityFailure } from './use-agent-activity-writes'
import {
  chatPaneKey,
  chatPaneKeySessionId
} from '../../../src/shared/agent-session/view/chat-pane-address'
import { folderWorkspaceKey } from '../../../src/shared/workspace/identity/workspace-scope'
import { useChatOptionsSheet, type ChatOptionsChat } from '../fork-bots/use-chat-options-sheet'
import { useRpcClientContext } from '../transport/connection/client-context'
import { scopeRpcClientToExecutionHost } from '../worktree/execution-hosts/execution-host-scoped-rpc-client'
import { mobileSessionChatPanelTarget } from '../session/mobile-session-item-target'

/**
 * Tap opens the agent's tab and marks it read; long-press offers its chat's own options, then it,
 * its workspace, its title and the desktop's read and clear. Shared by Home's lists and its drawer.
 */
export function useAgentListRowActions(
  toastBottomInset: number,
  hosts: readonly HostProfile[],
  applyActivity: (
    rows: readonly AgentListRow[],
    change: AgentActivityChange
  ) => Promise<AgentActivityFailure[]>,
  extras: {
    /** A bot's chat's own bot options, opened once the chat's sheet has closed; null when unlisted. */
    botOptionsOf?: (row: AgentListRow) => (() => void) | null
    /** Where a picked chat opens; the menu drawer hands it to Home. */
    openSession?: (params: MobileSessionRouteParams) => void
  } = {}
) {
  const t = useMobileTranslation()
  const openMobileSession = useOpenMobileSession()
  const openSession = extras.openSession ?? openMobileSession
  const { getAllClients } = useRpcClientContext()
  const clipboard = useClipboardWriter()
  const { message, showToast } = useTransientToast()
  const options = useChatOptionsSheet(
    (row: AgentListRow) => ({
      title: row.title,
      message: row.entry.workspaceName,
      chat: chatOf(row),
      more: listActions(row)
    }),
    showToast
  )

  const open = useCallback(
    (row: AgentListRow, withPane: boolean, botItem?: string) =>
      openSession({
        hostId: row.hostId,
        worktreeId: row.entry.worktreeId,
        name: row.entry.workspaceName,
        // Home's lists span desktops, so Back returns to them rather than to this desktop's list.
        standalone: true,
        ...(withPane ? { paneKey: row.entry.agent.paneKey } : {}),
        ...(botItem ? { botItem } : {}),
        ...(row.entry.executionHost ? { executionHost: row.entry.executionHost } : {})
      }),
    [openSession]
  )
  const change = useCallback(
    (rows: readonly AgentListRow[], next: AgentActivityChange) => {
      if (rows.length === 0) {
        return
      }
      void applyActivity(rows, next).then((failures) => {
        const failure = failures[0]
        if (!failure) {
          return
        }
        const desktop = hosts.find((host) => host.id === failure.hostId)?.name
        showToast(
          failure.needsDesktopWindow && desktop
            ? t('agents.activity.needsWindow', 'Couldn’t update. Open Orca on {{desktop}}.', {
                desktop
              })
            : t('agents.activity.failed', 'Couldn’t update the agent list.')
        )
      })
    },
    [applyActivity, hosts, showToast, t]
  )
  const handlers = useMemo<AgentListRowHandlers>(
    () => ({
      onOpen: (row) => {
        // Like desktop opening a pane; a refusal here isn't worth interrupting the open.
        if (row.unread) {
          void applyActivity([row], { unread: false })
        }
        open(row, true)
      },
      onLongPress: options.offer,
      // Only rows the desktop gave a verdict for; the phone never invents read state.
      onSetRead: (rows, read) =>
        change(
          rows.filter((row) => row.unread !== undefined),
          { unread: !read }
        ),
      onClear: (rows) =>
        change(
          rows.filter((row) => row.clearable),
          { cleared: true }
        )
    }),
    [applyActivity, change, open, options.offer]
  )

  // A relayed server's chat takes its calls through the paired desktop, routed to that server.
  const chatOf = (row: AgentListRow): ChatOptionsChat | null => {
    const sessionId = chatPaneKeySessionId(row.entry.agent.paneKey)
    const paired = getAllClients().find((entry) => entry.hostId === row.hostId)?.client
    const server = row.entry.executionHost
    if (!sessionId || row.offline || !paired) {
      return null
    }
    return {
      client: server ? scopeRpcClientToExecutionHost(paired, server) : paired,
      sessionId,
      agent: row.entry.agent.agentType ?? null,
      // As the chat's own sheet offers Finalize: whenever the chat isn't working.
      working: agentListRowCondition(row) === 'working',
      worker: isWorkerAgent(row.entry.agent),
      open: (ask) => open(row, true, mobileSessionChatPanelTarget(ask)),
      openChat: (next) =>
        openSession({
          hostId: row.hostId,
          worktreeId:
            next.kind === 'chat'
              ? row.entry.worktreeId
              : folderWorkspaceKey(next.folderWorkspaceId),
          paneKey: chatPaneKey(next.sessionId),
          standalone: true,
          // A handoff's bot chat runs on the same server as the chat it came from.
          ...(server ? { executionHost: server } : {})
        })
    }
  }
  const listActions = (row: AgentListRow): ActionSheetAction[] => {
    const offlineHint = row.offline
      ? t('agents.actions.offlineHint', 'Its desktop is offline.')
      : undefined
    const openBotOptions = extras.botOptionsOf?.(row)
    return [
      ...(openBotOptions
        ? [
            {
              id: 'bot-options',
              label: t('agents.actions.botOptions', 'Bot options'),
              icon: Bot,
              navigates: true,
              closeBeforePress: true,
              onPress: openBotOptions
            }
          ]
        : []),
      {
        id: 'open',
        label: t('agents.actions.open', 'Open'),
        icon: ArrowUpRight,
        disabled: row.offline,
        hint: offlineHint,
        closeBeforePress: true,
        onPress: () => handlers.onOpen(row)
      },
      {
        id: 'workspace',
        label: t('agents.actions.goToWorkspace', 'Go to workspace'),
        icon: Folder,
        disabled: row.offline,
        hint: offlineHint,
        closeBeforePress: true,
        onPress: () => open(row, false)
      },
      ...(row.unread === undefined
        ? []
        : [
            {
              id: 'read',
              label: row.unread
                ? t('agents.actions.markRead', 'Mark as read')
                : t('agents.actions.markUnread', 'Mark as unread'),
              icon: row.unread ? Eye : EyeOff,
              onPress: () => handlers.onSetRead([row], row.unread === true)
            }
          ]),
      {
        id: 'copy-title',
        label: t('agents.actions.copyTitle', 'Copy title'),
        icon: Copy,
        closeBeforePress: true,
        onPress: () => {
          void clipboard.writeText(row.title).then(
            () => showToast(t('agents.actions.copied', 'Copied')),
            () => Alert.alert(t('agents.actions.copyFailed', 'Couldn’t copy the title'))
          )
        }
      },
      ...(row.clearable
        ? [
            {
              id: 'clear',
              label: t('agents.actions.clear', 'Clear from list'),
              icon: X,
              onPress: () => handlers.onClear([row])
            }
          ]
        : [])
    ]
  }
  const sheet = (
    <>
      {options.sheet}
      <TransientToast message={message} bottomInset={toastBottomInset} />
    </>
  )
  return { handlers, sheet }
}
