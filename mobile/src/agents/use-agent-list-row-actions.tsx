import { ArrowUpRight, Copy, Eye, EyeOff, Folder, X } from 'lucide-react-native'
import { forkChatMenuActions } from '../fork-bots/fork-chat-menu-actions'
import { useCallback, useMemo, useState } from 'react'
import { Alert } from 'react-native'
import { ActionSheetModal, type ActionSheetAction } from '../components/sheets/ActionSheetModal'
import { TransientToast, useTransientToast } from '../components/feedback/TransientToast'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useClipboardWriter } from '../platform/clipboard/clipboard'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import type { HostProfile } from '../host-catalog/host-profile'
import {
  agentListRowCondition,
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
import {
  MobileForkChatActionDrawer,
  type ActionDrawerKind
} from '../fork-bots/MobileChatSessionActionsSheet'
import {
  mobileForkActionErrorText,
  runMobileFinishChat,
  type MobileForkChatOpenTarget
} from '../fork-bots/mobile-fork-chat-actions'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { scopeRpcClientToExecutionHost } from '../worktree/execution-hosts/execution-host-scoped-rpc-client'
import { usePrefetchMobileSwitchProviders } from '../fork-bots/mobile-switch-providers'

/**
 * Tap opens the agent's tab and marks it read; long-press offers it, its workspace, its title and
 * the desktop's read and clear. Shared by Feed and Agents.
 */
export function useAgentListRowActions(
  toastBottomInset: number,
  hosts: readonly HostProfile[],
  applyActivity: (
    rows: readonly AgentListRow[],
    change: AgentActivityChange
  ) => Promise<AgentActivityFailure[]>
) {
  const t = useMobileTranslation()
  const openMobileSession = useOpenMobileSession()
  const clipboard = useClipboardWriter()
  const { message, showToast } = useTransientToast()
  const [target, setTarget] = useState<AgentListRow | null>(null)
  // Switch provider or Handoff to bot for a row's chat, opened once the row's sheet has closed;
  // kept, not `open`, while its drawer slides away.
  const [chatDrawer, setChatDrawer] = useState<{
    kind: Exclude<ActionDrawerKind, null>
    row: AgentListRow
    sessionId: string
    open: boolean
  } | null>(null)
  const actionRow = chatDrawer?.row ?? target
  const { client: pairedClient } = useHostClient(actionRow?.hostId)
  // A relayed server's chat takes its calls through the paired desktop, routed to that server.
  const serverHost = actionRow?.entry.executionHost
  const drawerClient =
    pairedClient && serverHost
      ? scopeRpcClientToExecutionHost(pairedClient, serverHost)
      : pairedClient
  usePrefetchMobileSwitchProviders(
    drawerClient,
    target && !target.offline ? chatPaneKeySessionId(target.entry.agent.paneKey) : null
  )

  const open = useCallback(
    (row: AgentListRow, withPane: boolean) =>
      openMobileSession({
        hostId: row.hostId,
        worktreeId: row.entry.worktreeId,
        name: row.entry.workspaceName,
        // Home's lists span desktops, so Back returns to them rather than to this desktop's list.
        standalone: true,
        ...(withPane ? { paneKey: row.entry.agent.paneKey } : {}),
        ...(row.entry.executionHost ? { executionHost: row.entry.executionHost } : {})
      }),
    [openMobileSession]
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
      onLongPress: setTarget,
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
    [applyActivity, change, open]
  )

  const title = target?.title
  const offlineHint = target?.offline
    ? t('agents.actions.offlineHint', 'Its desktop is offline.')
    : undefined
  const openForkChat = (row: AgentListRow, next: MobileForkChatOpenTarget): void =>
    openMobileSession({
      hostId: row.hostId,
      worktreeId:
        next.kind === 'chat' ? row.entry.worktreeId : folderWorkspaceKey(next.folderWorkspaceId),
      paneKey: chatPaneKey(next.sessionId),
      standalone: true,
      // A handoff's bot chat runs on the same server as the chat it came from.
      ...(row.entry.executionHost ? { executionHost: row.entry.executionHost } : {})
    })
  const chatActions = (row: AgentListRow): ActionSheetAction[] => {
    const sessionId = chatPaneKeySessionId(row.entry.agent.paneKey)
    if (!sessionId || row.offline) {
      return []
    }
    const condition = agentListRowCondition(row)
    const finish = (): void => {
      if (!drawerClient) {
        return
      }
      void runMobileFinishChat(drawerClient, sessionId)
        .then((result) =>
          showToast(
            result.outcome === 'archived'
              ? t('fork.finishChat.archived', 'Chat finalized and archived')
              : t('fork.finishChat.stillOpen', 'Still open ({{count}})', {
                  count: result.items.length
                })
          )
        )
        .catch((error: unknown) =>
          showToast(
            mobileForkActionErrorText(
              error,
              t('fork.finishChat.failed', 'Couldn’t finalize the chat'),
              t
            )
          )
        )
    }
    return forkChatMenuActions(
      {
        onSwitchProvider: () => setChatDrawer({ kind: 'switch', row, sessionId, open: true }),
        onHandoffToBot: () => setChatDrawer({ kind: 'handoff', row, sessionId, open: true }),
        ...(condition === 'done' || condition === 'resolve' ? { onFinish: finish } : {})
      },
      t,
      'after-close'
    )
  }
  const actions = (row: AgentListRow): ActionSheetAction[] => [
    ...chatActions(row),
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
        void clipboard.writeText(title ?? '').then(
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
  const sheet = (
    <>
      <ActionSheetModal
        visible={target !== null}
        title={title}
        message={target?.entry.workspaceName}
        actions={target ? actions(target) : []}
        onClose={() => setTarget(null)}
      />
      {chatDrawer && drawerClient ? (
        <MobileForkChatActionDrawer
          kind={chatDrawer.open ? chatDrawer.kind : null}
          client={drawerClient}
          sessionId={chatDrawer.sessionId}
          current={{ agent: chatDrawer.row.entry.agent.agentType, model: null }}
          onClose={() => setChatDrawer((shown) => shown && { ...shown, open: false })}
          onAfterClose={() => setChatDrawer((shown) => (shown?.open ? shown : null))}
          openChat={(next) => openForkChat(chatDrawer.row, next)}
          showToast={showToast}
        />
      ) : null}
      <TransientToast message={message} bottomInset={toastBottomInset} />
    </>
  )
  return { handlers, sheet }
}
