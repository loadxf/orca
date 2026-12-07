import { Bot } from 'lucide-react-native'
import { shouldShowSessionHeaderChecksAction } from './session-panel-host'
import type { ActionSheetAction } from '../components/sheets/ActionSheetModal'
import { mobileAgentLoadStatusRow } from './agent-launch/mobile-agent-load-status-row'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import {
  useWorkspaceExecutionHost,
  workspaceRouteHref
} from '../navigation/workspace-execution-host'
import type { MobileSessionPresentationModel } from './use-mobile-session-presentation'
import { useHostUpdateToast } from '../host-update-notice/HostUpdateNotice'

export function useMobileSessionPanelRouteActions(scope: MobileSessionPresentationModel) {
  const t = useMobileTranslation()
  const hostUpdate = useHostUpdateToast()
  const executionHost = useWorkspaceExecutionHost()
  const {
    hostId,
    worktreeId,
    isFolderWorkspaceRoute,
    isFloatingWorkspaceRoute,
    router,
    worktreeName,
    prRepoContextLoaded,
    prIsGithubRepo,
    pendingDiffNotesDelivery,
    setPendingDiffNotesDelivery,
    creating,
    creatingBrowser,
    creatingMarkdown,
    setShowCreateTabDrawer,
    createTabAgentLoadState,
    createTabAgentOptions,
    agentSessionHistorySupported,
    clearDeliveredDiffComments,
    sendDiffNotesToNewAgent,
    handleCreateTerminal,
    setCreateError,
    setShowQuickCommands,
    quickCommandsSupported,
    showToast
  } = scope
  const agentStatusRow = (errorHint: string): ActionSheetAction | null =>
    mobileAgentLoadStatusRow({
      loadState: createTabAgentLoadState,
      optionCount: createTabAgentOptions.length,
      errorHint,
      t
    })
  const createTabAgentStatusRow = agentStatusRow(
    t('session.usePanelRouteActions.checkHostHint', 'Check the host connection')
  )
  const sendDiffNotesStatusRow = agentStatusRow(
    t('session.usePanelRouteActions.copyNotesHint', 'Copy notes instead')
  )
  const sendDiffNotesAgentActions: ActionSheetAction[] =
    pendingDiffNotesDelivery === null
      ? []
      : sendDiffNotesStatusRow
        ? [sendDiffNotesStatusRow]
        : createTabAgentOptions.map((option) => ({
            id: `agent:${option.agent}`,
            label: option.label,
            hint: t('session.usePanelRouteActions.newSessionHint', 'New agent session'),
            icon: Bot,
            onPress: () => {
              const delivery = pendingDiffNotesDelivery
              setPendingDiffNotesDelivery(null)
              if (!delivery) {
                return
              }
              void sendDiffNotesToNewAgent(delivery, async () => {
                await handleCreateTerminal(option.agent, {
                  initialPrompt: delivery.prompt,
                  onPromptSent: () => void clearDeliveredDiffComments(delivery.comments)
                })
              })
            }
          }))

  const openAgentSessionHistory = () => {
    const params = new URLSearchParams({ name: worktreeName || '', origin: 'session' })
    router.push(
      workspaceRouteHref(
        `/h/${hostId}/agent-history/${encodeURIComponent(worktreeId)}?${params.toString()}`,
        executionHost
      )
    )
  }
  const showAgentSessionHistoryAction =
    !isFolderWorkspaceRoute && !isFloatingWorkspaceRoute && agentSessionHistorySupported === true
  const showChecksAction = shouldShowSessionHeaderChecksAction({
    isFolderWorkspaceRoute: isFolderWorkspaceRoute || isFloatingWorkspaceRoute,
    repoContextLoaded: prRepoContextLoaded,
    hostedChecksSupported: prIsGithubRepo
  })
  const createTabBusy = creating || creatingBrowser || creatingMarkdown
  const handleOpenNewTab = () => {
    setCreateError('')
    setShowCreateTabDrawer(true)
  }
  const handleOpenQuickCommands = () => {
    if (quickCommandsSupported === true) {
      setShowQuickCommands(true)
      return
    }
    showToast(
      quickCommandsSupported === false
        ? hostUpdate
        : t(
            'session.tabStrip.checkingCapabilities',
            'Checking desktop capabilities — try again in a moment'
          ),
      1600
    )
  }
  return {
    createTabAgentStatusRow,
    sendDiffNotesAgentActions,
    openAgentSessionHistory,
    showAgentSessionHistoryAction,
    showChecksAction,
    createTabBusy,
    handleOpenNewTab,
    handleOpenQuickCommands
  }
}

export type MobileSessionPanelRouteActionsModel = MobileSessionPresentationModel &
  ReturnType<typeof useMobileSessionPanelRouteActions>
