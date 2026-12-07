import { useState } from 'react'
import { useNow } from '../hooks/use-now'
import { openExternalLink } from '../platform/external-links/external-link'
import { workspaceRouteHref } from '../navigation/workspace-execution-host'
import { useWorkspaceServer } from '../worktree/execution-hosts/workspace-server'
import { ActionSheetContent } from '../components/sheets/ActionSheetModal'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { BottomDrawerModalHost } from '../components/bottom-drawer/bottom-drawer-modal-host'
import { ConfirmModal } from '../components/sheets/ConfirmModal'
import { OrcaHookTrustDrawer } from '../components/hook-trust/OrcaHookTrustDrawer'
import { NewWorktreeModalController } from '../new-workspace/creation/modal/NewWorktreeModalController'
import { hostNewWorktreeSessionRoute } from '../host-new-worktree-session-route'
import type { Worktree } from '../worktree/workspace-list/workspace-list-types'
import { WorkspaceOptionsSheet } from './workspace-options/workspace-options-sheet'
import { HostNewBotSheet } from './host-new-bot-sheet'
import { WorkspaceDetailsSheet } from './workspace-actions/workspace-details-sheet'
import { WorkspaceRenameSheet } from './workspace-actions/workspace-rename-sheet'
import { WorkspaceStatusSheet } from './workspace-actions/workspace-status-sheet'
import { WorkspaceDeleteConfirmSheet } from './workspace-actions/workspace-delete-confirm-sheet'
import { useWorkspaceRowMenuActions } from './workspace-actions/use-workspace-row-menu-actions'
import { useWorkspaceHandToBot } from './workspace-actions/use-workspace-hand-to-bot'
import { useBottomDrawerFollowUp } from '../components/bottom-drawer/use-bottom-drawer-follow-up'
import type { HostScreenController } from './use-host-screen-controller'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { ActionSheetAction } from '../components/sheets/ActionSheetModal'
import { MobileRepoIcon } from '../components/icons/MobileRepoIcon'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useRepoLookById } from './catalog/host-repo-looks'
import { HostUpdateToast } from '../host-update-notice/HostUpdateNotice'
import { isRemoteExecutionHostId } from '../../../src/shared/execution-host/execution-host'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TransientToast, useTransientToast } from '../components/feedback/TransientToast'
import {
  chatPaneKey,
  chatPaneKeySessionId
} from '../../../src/shared/agent-session/view/chat-pane-address'
import { folderWorkspaceKey } from '../../../src/shared/workspace/identity/workspace-scope'
import {
  MobileForkChatActionPanel,
  type ActionDrawerKind
} from '../fork-bots/MobileChatSessionActionsSheet'
import {
  mobileForkActionErrorText,
  runMobileFinishChat,
  type MobileForkChatOpenTarget
} from '../fork-bots/mobile-fork-chat-actions'
import { workspaceRowChatSessionId } from '../fork-bots/workspace-row-chat-session'
import { usePrefetchMobileSwitchProviders } from '../fork-bots/mobile-switch-providers'
import { agentRowChatCondition } from '../agents/agent-row-chat-condition'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import { chatPanelActions } from '../fork-bots/fork-chat-menu-actions'
import { isWorkerAgent } from '../agents/agent-list-rows'
import { rpcClientForExecutionHost } from '../worktree/execution-hosts/execution-host-scoped-rpc-client'
import { mobileSessionChatPanelTarget } from '../session/mobile-session-item-target'

// The sheet's one muted line: the project, then the branch when the name doesn't already say it.
function workspaceSubjectLine(row: Worktree): string {
  const branch = row.branch.replace(/^refs\/heads\//, '')
  const name = row.displayName || row.repo
  return [row.repo, branch && branch !== name ? branch : null].filter(Boolean).join(' · ')
}

export function HostScreenOverlays({ controller }: { controller: HostScreenController }) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const insets = useSafeAreaInsets()
  // A workspace on a server the computer reaches: its refusal names that server.
  const deleteHostId = controller.actions.deleteFailure?.item.hostId
  const deleteServerName =
    deleteHostId && isRemoteExecutionHostId(deleteHostId)
      ? controller.state.hostLabelById.get(deleteHostId)
      : undefined
  const {
    actions,
    catalog,
    client,
    connState,
    existingWorktreePaths,
    hostCapabilities,
    hostDisplay,
    hostId,
    state
  } = controller
  const actionTarget = state.actionTarget
  const repoLookById = useRepoLookById(controller.sectionsResult.repoById)
  // Tied to the menu's row, so a menu closed elsewhere never reopens on the rename sheet.
  const [renameTarget, setRenameTarget] = useState<Worktree | null>(null)
  const [statusTarget, setStatusTarget] = useState<Worktree | null>(null)
  // Hand off's two choices, swapped into the drawer when both are offered.
  const [handOffChoices, setHandOffChoices] = useState<ActionSheetAction[] | null>(null)
  // The row chat's Switch provider or Handoff to bot page, swapped into the same drawer.
  // Kept through the drawer's close, so the page neither empties nor shrinks while it slides away.
  const [chatPanel, setChatPanel] = useState<{
    kind: Exclude<ActionDrawerKind, null>
    sessionId: string
    agent: string | null
    closing?: true
  } | null>(null)
  const toast = useTransientToast()
  const now = useNow(30_000, actionTarget !== null)
  const openMobileSession = useOpenMobileSession()
  const chatSessionId = actionTarget
    ? workspaceRowChatSessionId(actionTarget.agents, state.actionAgentPaneKey)
    : null
  const chatAgent = chatSessionId
    ? actionTarget?.agents?.find((agent) => chatPaneKeySessionId(agent.paneKey) === chatSessionId)
    : undefined
  const chatAgentType = chatAgent?.agentType ?? null
  // A server workspace's chat takes its calls through the desktop, routed to that server.
  const chatClient =
    client && actionTarget
      ? rpcClientForExecutionHost(client, hostCapabilities, actionTarget.hostId)
      : null
  usePrefetchMobileSwitchProviders(chatClient, chatSessionId)
  // A close marks the page as leaving; a menu reopened meanwhile, for this row or another, opens on
  // its first page instead of springing back to it.
  if (chatPanel && !actionTarget && !chatPanel.closing) {
    setChatPanel({ ...chatPanel, closing: true })
  } else if (
    chatPanel &&
    actionTarget &&
    (chatPanel.closing || chatPanel.sessionId !== chatSessionId)
  ) {
    setChatPanel(null)
  }
  const chatCondition = chatAgent
    ? agentRowChatCondition(chatAgent, actionTarget?.agents ?? [], now)
    : null
  const openForkChat = (target: MobileForkChatOpenTarget): void => {
    if (!hostId || !actionTarget) {
      return
    }
    openMobileSession({
      hostId,
      worktreeId:
        target.kind === 'chat'
          ? actionTarget.worktreeId
          : folderWorkspaceKey(target.folderWorkspaceId),
      paneKey: chatPaneKey(target.sessionId),
      // A handoff's bot chat runs on the same server as the chat it came from.
      ...(actionTarget.hostId ? { executionHost: actionTarget.hostId } : {})
    })
  }
  const handToBot = useWorkspaceHandToBot({
    controller,
    closeMenuThen: (then) => menuFollowUp.closeThen(then)
  })
  const closeActionSheet = () => {
    setRenameTarget(null)
    setStatusTarget(null)
    setHandOffChoices(null)
    handToBot.reset()
    state.setConfirmDelete(null)
    state.setActionTarget(null)
  }
  const menuFollowUp = useBottomDrawerFollowUp(closeActionSheet)
  // A server row's screens are offered by what that server supports, not the desktop.
  const actionServer = useWorkspaceServer({
    client,
    connState,
    desktopCapabilities: hostCapabilities,
    executionHost: actionTarget?.hostId
  })
  const rowMenuActions = useWorkspaceRowMenuActions({
    controller,
    row: actionTarget,
    server: actionServer,
    onRename: setRenameTarget,
    onMoveToStatus: setStatusTarget,
    onHandToBot: handToBot.open,
    onChooseHandOff: setHandOffChoices,
    chatActions:
      chatClient && chatSessionId && actionTarget
        ? {
            ...chatPanelActions(
              chatSessionId,
              chatAgent !== undefined && isWorkerAgent(chatAgent),
              (ask) => {
                closeActionSheet()
                const pane = chatPaneKey(chatSessionId)
                actions.openWorktreeSession(actionTarget, pane, mobileSessionChatPanelTarget(ask))
              }
            ),
            onSwitchProvider: () =>
              setChatPanel({ kind: 'switch', sessionId: chatSessionId, agent: chatAgentType }),
            onHandoffToBot: () =>
              setChatPanel({ kind: 'handoff', sessionId: chatSessionId, agent: chatAgentType }),
            ...(chatCondition === 'done' || chatCondition === 'resolve'
              ? {
                  onFinish: () => {
                    void runMobileFinishChat(chatClient, chatSessionId)
                      .then((result) =>
                        toast.showToast(
                          result.outcome === 'archived'
                            ? t('fork.finishChat.archived', 'Chat finalized and archived')
                            : t('fork.finishChat.stillOpen', 'Still open ({{count}})', {
                                count: result.items.length
                              })
                        )
                      )
                      .catch((error: unknown) =>
                        toast.showToast(
                          mobileForkActionErrorText(
                            error,
                            t('fork.finishChat.failed', 'Couldn’t finalize the chat'),
                            t
                          )
                        )
                      )
                  }
                }
              : {})
          }
        : null
  })
  const repoLook = actionTarget ? repoLookById.get(actionTarget.repoId) : undefined

  return (
    <>
      <WorkspaceOptionsSheet controller={controller} />
      <HostNewBotSheet controller={controller} />
      {handToBot.newBotSheet}

      {/* iOS cannot present over a closing sibling Modal; delete's confirm, trust prompt and failure share one. */}
      <BottomDrawerModalHost>
        <BottomDrawer
          visible={actionTarget != null}
          dismissible={!handToBot.busy}
          // The row chat's Switch provider and Handoff to bot pages fill the drawer, as in the chat.
          fillAvailable={chatPanel !== null}
          contentScrollable={chatPanel === null}
          // Back on a chat's page returns to the row's menu, as the page's Back button does.
          onBack={chatPanel ? () => setChatPanel(null) : undefined}
          {...menuFollowUp.drawerProps}
          onAfterClose={() => {
            setChatPanel(null)
            menuFollowUp.drawerProps.onAfterClose()
          }}
        >
          {state.confirmDelete ? (
            <WorkspaceDeleteConfirmSheet
              row={state.confirmDelete}
              hostId={hostId ?? ''}
              rowClient={
                actionServer.routeHost === undefined
                  ? client
                  : (actionServer.server?.client ?? null)
              }
              routeHost={actionServer.routeHost ?? undefined}
              onCancel={() => state.setConfirmDelete(null)}
              onDelete={() => {
                if (state.confirmDelete) {
                  void actions.handleDeleteWorktree(state.confirmDelete)
                }
                state.setConfirmDelete(null)
                state.setActionTarget(null)
              }}
            />
          ) : actionTarget && renameTarget === actionTarget ? (
            <WorkspaceRenameSheet
              hostId={hostId ?? ''}
              hostName={hostDisplay.title}
              row={actionTarget}
              rename={actions.renameWorktree}
              blockedOffline={actions.workspaceRenameWrite.blockedOffline}
              onClose={closeActionSheet}
            />
          ) : actionTarget && statusTarget === actionTarget ? (
            <WorkspaceStatusSheet
              row={actionTarget}
              statuses={state.view.workspaceStatuses}
              onPick={actions.setWorktreeStatus}
              onClose={closeActionSheet}
            />
          ) : chatPanel && chatClient ? (
            <MobileForkChatActionPanel
              kind={chatPanel.kind}
              client={chatClient}
              sessionId={chatPanel.sessionId}
              current={{ agent: chatPanel.agent, model: null }}
              onBack={() => setChatPanel(null)}
              onClose={closeActionSheet}
              openChat={openForkChat}
              showToast={toast.showToast}
            />
          ) : actionTarget && handToBot.target === actionTarget ? (
            handToBot.sheet(actionTarget, closeActionSheet)
          ) : handOffChoices ? (
            <ActionSheetContent
              title={t('hostScreen.hostScreenOverlays.handOff', 'Hand off')}
              actions={handOffChoices.map((choice) => ({
                ...choice,
                onPress: () => {
                  setHandOffChoices(null)
                  choice.onPress()
                }
              }))}
            />
          ) : (
            <ActionSheetContent
              actions={rowMenuActions}
              title={actionTarget ? actionTarget.displayName || actionTarget.repo : undefined}
              message={actionTarget ? workspaceSubjectLine(actionTarget) : undefined}
              headerIcon={
                actionTarget ? (
                  <MobileRepoIcon
                    repoIcon={repoLook?.icon ?? null}
                    size={17}
                    color={repoLook?.color ?? colors.textSecondary}
                  />
                ) : undefined
              }
            >
              {actionTarget ? (
                <WorkspaceDetailsSheet
                  row={actionTarget}
                  onOpenLink={(url) => {
                    openExternalLink(url)
                    state.setActionTarget(null)
                  }}
                />
              ) : null}
            </ActionSheetContent>
          )}
        </BottomDrawer>

        <OrcaHookTrustDrawer
          visible={actions.archiveTrustRequest != null}
          prompt={actions.archiveTrustRequest?.prompt ?? null}
          onRunOnce={() => void actions.approveArchiveTrust(false)}
          onAlwaysTrust={() => void actions.approveArchiveTrust(true)}
          onDontRun={actions.skipArchiveHook}
          onClose={actions.cancelArchiveTrust}
        />

        <ConfirmModal
          visible={actions.archiveHookFailure != null}
          title={t('hostScreen.hostScreenOverlays.deleteFailed', 'Failed to delete "{{name}}"', {
            name:
              actions.archiveHookFailure?.item.displayName || actions.archiveHookFailure?.item.repo
          })}
          message={actions.archiveHookFailure?.message}
          confirmLabel={t('common.delete', 'Delete')}
          destructive
          onConfirm={actions.deleteDespiteArchiveHookFailure}
          onCancel={actions.dismissArchiveHookFailure}
        />

        <ConfirmModal
          visible={actions.deleteFailure != null && !actions.deleteFailure.hostUpdate}
          title={t('hostScreen.hostScreenOverlays.deleteFailed', 'Failed to delete "{{name}}"', {
            name: actions.deleteFailure?.item.displayName || actions.deleteFailure?.item.repo
          })}
          message={actions.deleteFailure?.message}
          confirmLabel={t('common.ok', 'OK')}
          cancelLabel={null}
          onConfirm={actions.dismissDeleteFailure}
          onCancel={actions.dismissDeleteFailure}
        />
      </BottomDrawerModalHost>

      <TransientToast message={toast.message} bottomInset={insets.bottom} />

      <HostUpdateToast
        visible={actions.deleteFailure?.hostUpdate === true}
        {...(deleteServerName ? { serverName: deleteServerName } : {})}
        onDismiss={actions.dismissDeleteFailure}
        bottomInset={insets.bottom}
        {...(hostId ? { hostId } : {})}
      />

      <ConfirmModal
        visible={state.confirmRemoveHost}
        title={t('hostScreen.hostScreenOverlays.removeHost', 'Remove Host')}
        message={t(
          'hostScreen.hostScreenOverlays.removeHostMessage',
          'Remove "{{name}}"? You can re-pair later.',
          { name: state.hostName }
        )}
        confirmLabel={t('common.remove', 'Remove')}
        destructive
        onConfirm={() => void actions.handleRemoveHost()}
        onCancel={() => state.setConfirmRemoveHost(false)}
      />

      <NewWorktreeModalController
        visible={state.showNewWorktree}
        client={client}
        hostCapabilities={hostCapabilities}
        hostId={hostId}
        hostLabelById={state.hostLabelById}
        existingWorktreePaths={existingWorktreePaths}
        existingWorktrees={state.worktrees}
        // Use the platform opener: React Native Linking.openURL resolves without opening anything inside the shell’s WebView.
        openExternalUrl={openExternalLink}
        onCreated={(worktreeId, worktreeName, warning, executionHost) => {
          void catalog.fetchWorktrees({ allowDuringModal: true })
          actions.navigateFromHostList(
            workspaceRouteHref(
              hostNewWorktreeSessionRoute(hostId, worktreeId, worktreeName, warning),
              executionHost
            )
          )
        }}
        onClose={actions.closeNewWorktreeModal}
      />
    </>
  )
}
