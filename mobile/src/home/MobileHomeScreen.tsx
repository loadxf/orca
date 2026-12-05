import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, BackHandler, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { ActionSheetModal } from '../components/sheets/ActionSheetModal'
import { ConfirmModal } from '../components/sheets/ConfirmModal'
import { getHostListActionSheetActions } from '../host-list-action-sheet-actions'
import { triggerError, triggerMediumImpact } from '../platform/haptics/haptics'
import { useSoftKeyboard } from '../platform/keyboard/keyboard-occlusion'
import { useMobileDictationClearance } from '../dictation/mobile-dictation-host-context'
import { useAgentListRowActions } from '../agents/use-agent-list-row-actions'
import { useOpenMobileTasks } from '../tasks/use-open-mobile-tasks'
import { useOpenMobileAutomations } from '../automations/use-open-mobile-automations'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import {
  useDisconnectHostClient,
  useForceReconnect,
  useForgetHostClient
} from '../transport/connection/host-client-hooks'
import { hostEndpointLabel } from '../transport/hosts/host-endpoint-label'
import { resolveHomeHostConnectionState } from '../transport/hosts/home-host-auto-connect'
import { removeHostAndCloseClient } from '../host-catalog/host-removal-lifecycle'
import { loadHostCatalog } from '../host-catalog/host-store'
import type { HostCatalogEntry, HostProfile } from '../host-catalog/host-profile'
import { useOpenMobileHostEdit } from '../host-screen/identity/use-open-mobile-host-edit'
import { mobileConnectionPathLabel } from '../transport/connection/mobile-connection-path-label'
import { newWorkspaceOverlayHref } from '../new-workspace/new-workspace-overlay-route'
import { handOffPastedPairingCode } from '../pairing/pasted-pairing-code'
import { useMobileHomeData } from './use-mobile-home-data'
import { useHomeSparePage } from './use-home-spare-page'
import { HomeNewBotSheet } from './bots/HomeNewBotSheet'
import { homeNewBotComputers, type HomeBotRow } from './bots/home-bot-rows'
import { useOpenBotHome } from '../bots/use-open-bot-home'
import { MobileHomeFab } from './pages/MobileHomeFab'
import { publishHomeUsageFacts } from './usage/home-usage-facts'
import { MobileHomeMenu } from './menu/MobileHomeMenu'
import { MobileHomeMenuBar } from './menu/MobileHomeMenuBar'
import { MobileHomeMenuPage, type HomeMenuPage } from './menu/MobileHomeMenuPage'
import { MobileHomeMenuPageContent } from './menu/MobileHomeMenuPageContent'
import { MobileNewChatPanel } from './new-chat/MobileNewChatPanel'
import { readLastChat } from './menu/last-chat-store'
import { useNewChat } from './new-chat/use-new-chat'

export function MobileHomeScreen() {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const data = useMobileHomeData()
  useHomeSparePage(data.hostCatalogLoaded ? data.sortedHosts.map((host) => host.id) : [])
  const { sortedHosts, connectedHosts, hostStates, hostLastConnected, stats } = data
  useEffect(
    () =>
      publishHomeUsageFacts({
        hosts: sortedHosts,
        connectedHosts,
        hostStates,
        hostLastConnected,
        stats
      }),
    [sortedHosts, connectedHosts, hostStates, hostLastConnected, stats]
  )
  const insets = useSafeAreaInsets()
  const openMobileHostEdit = useOpenMobileHostEdit()
  const openMobileTasks = useOpenMobileTasks()
  const openMobileAutomations = useOpenMobileAutomations()
  const disconnectHostClient = useDisconnectHostClient()
  const forgetHostClient = useForgetHostClient()
  const queryClient = useQueryClient()
  const forceReconnectHost = useForceReconnect()
  const [actionTarget, setActionTarget] = useState<HostProfile | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; name: string } | null>(null)
  // The page open over the menu; null shows the menu.
  const [page, setPage] = useState<HomeMenuPage | null>(null)
  const [automationsHostId, setAutomationsHostId] = useState<string | null>(null)
  const [newBotOpen, setNewBotOpen] = useState(false)
  const openBotHome = useOpenBotHome({ standalone: true })
  const [menuBarHeight, setMenuBarHeight] = useState(0)
  const [agentsBarHeight, setAgentsBarHeight] = useState(0)
  const [botsBarHeight, setBotsBarHeight] = useState(0)
  const [focused, setFocused] = useState(true)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => setFocused(false)
    }, [])
  )
  // What Home's bottom chrome covers: the menu's bar, or the open page's search bar.
  const bottomCovered =
    page === null
      ? menuBarHeight
      : page === 'projects'
        ? agentsBarHeight
        : page === 'bots'
          ? botsBarHeight
          : 0
  // The pill floats over whatever screen is on top, so only a focused Home asks it to clear Home's bars.
  useMobileDictationClearance(focused ? bottomCovered : 0)
  const agentActions = useAgentListRowActions(
    bottomCovered,
    data.sortedHosts,
    data.applyAgentActivity
  )

  const backToMenu = useCallback(() => setPage(null), [])
  const newChat = useNewChat(data)
  const { hide: hideNewChat } = newChat
  const choosing = newChat.open && page === null
  // Leaving a chat, by its menu button or Back, lands on the menu, not the page it was opened from.
  const chatSeenAt = useRef(0)
  useFocusEffect(
    useCallback(() => {
      const shownAt = readLastChat()?.shownAt ?? 0
      if (shownAt > chatSeenAt.current) {
        chatSeenAt.current = shownAt
        setPage(null)
        hideNewChat()
      }
    }, [hideNewChat])
  )

  // Android Back closes New chat's choices, or a page back to the menu, before it leaves the app.
  useFocusEffect(
    useCallback(() => {
      if (page === null && !choosing) {
        return undefined
      }
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (choosing) {
          hideNewChat()
        } else {
          setPage(null)
        }
        return true
      })
      return () => subscription.remove()
    }, [page, choosing, hideNewChat])
  )

  // Stable handlers keep the memoized desktop rows from redrawing on every Home update.
  const { router, setHostCatalog } = data

  const openHost = useCallback(
    (host: HostCatalogEntry) => {
      if (host.credentialStatus === 'missing') {
        router.push('/pair-scan')
      } else if (host.credentialStatus === 'temporarily-unavailable') {
        void loadHostCatalog()
          .then(setHostCatalog)
          .catch(() =>
            Alert.alert(
              t('home.screen.pairingCheckFailed', 'Could not check pairing'),
              t('home.screen.tryAgain', 'Please try again.')
            )
          )
      } else {
        router.push(`/h/${host.id}`)
      }
    },
    [router, setHostCatalog, t]
  )

  const openHostActions = useCallback((host: HostCatalogEntry) => {
    triggerMediumImpact()
    if (host.profile) {
      setActionTarget(host.profile)
    } else {
      setConfirmRemove(host)
    }
  }, [])

  const openTasks = useCallback((hostId: string) => openMobileTasks(hostId), [openMobileTasks])

  async function handleRemove(): Promise<void> {
    if (!confirmRemove) {
      return
    }
    const host = confirmRemove
    try {
      await removeHostAndCloseClient(host.id, forgetHostClient, queryClient)
      setConfirmRemove(null)
      data.setHostCatalog(await loadHostCatalog())
    } catch {
      setConfirmRemove(host)
      triggerError()
      Alert.alert(
        t('home.screen.removeComputerFailed', 'Couldn’t remove computer'),
        t('home.screen.tryAgain', 'Please try again.')
      )
    }
  }

  const pairDesktop = useCallback(() => router.push('/pair-scan'), [router])
  const pastePairingCode = useCallback(
    (code: string) => {
      handOffPastedPairingCode(code)
      router.push('/pair-scan')
    },
    [router]
  )
  const openSettings = useCallback(() => router.push('/settings'), [router])
  const openBot = useCallback(
    (row: HomeBotRow) =>
      row.offline
        ? Alert.alert(
            t('bots.list.cantReach', 'Can’t reach {{host}}. Its bots show when it’s back.', {
              host: row.hostLabel
            })
          )
        : row.kind === 'bot'
          ? openBotHome(row, row.bot)
          : router.push(
              `/h/${encodeURIComponent(row.pairedHostId)}/group/${encodeURIComponent(row.group.id)}`
            ),
    [openBotHome, router, t]
  )
  const { bots, allClients } = data
  // + shows only when a connected computer takes a new bot; the Bots page's lines say why not.
  const canCreateBot = useMemo(
    () => homeNewBotComputers(bots, t).some((computer) => computer.refusal === undefined),
    [bots, t]
  )
  const openNewBot = useCallback(() => setNewBotOpen(true), [])
  const clientOf = useCallback(
    (pairedHostId: string) =>
      allClients.find((entry) => entry.hostId === pairedHostId)?.client ?? null,
    [allClients]
  )
  const actionTargetPath = actionTarget ? data.hostConnections[actionTarget.id]?.path : undefined
  const actionTargetConnected =
    actionTarget != null && data.hostStates[actionTarget.id] === 'connected'

  const automationsHostConnected =
    automationsHostId != null && data.hostStates[automationsHostId] === 'connected'
  const newWorkspace = () =>
    data.router.push(newWorkspaceOverlayHref(data.connectedHosts.map((host) => host.id)))
  // Scheduled's +: a new automation on the connected computer it shows.
  const fab =
    page === 'scheduled' && automationsHostId && automationsHostConnected
      ? {
          label: t('home.automationsTab.newAutomation', 'New automation'),
          onPress: () => openMobileAutomations(automationsHostId, { create: true })
        }
      : null
  // Pages have no bar under them: their lists clear the home indicator, and the floating + when it shows.
  const pageBottom = insets.bottom + (fab ? FAB_CLEARANCE : 0)

  return (
    // Agent rows swipe; no gesture root sits above Home.
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.fill}>
          <View
            style={styles.fill}
            // The page over the menu is the screen; the menu under it is hidden from screen readers.
            accessibilityElementsHidden={page !== null}
            importantForAccessibility={page === null ? 'auto' : 'no-hide-descendants'}
          >
            <View style={styles.fill}>
              <MobileHomeMenu
                data={data}
                agentHandlers={agentActions.handlers}
                bottomInset={0}
                onOpenPage={setPage}
                onOpenBot={openBot}
                onPairDesktop={pairDesktop}
                onPastePairingCode={pastePairingCode}
              />
              {choosing ? (
                <MobileNewChatPanel
                  chat={newChat}
                  nameComputers={data.sortedHosts.length > 1}
                  onNewProject={
                    data.connectedHosts.length > 0
                      ? () => {
                          hideNewChat()
                          newWorkspace()
                        }
                      : undefined
                  }
                />
              ) : null}
            </View>
            <HomeMenuBarUnderKeyboard focused={focused && page === null}>
              <MobileHomeMenuBar
                bottomInset={insets.bottom}
                onOpenSettings={openSettings}
                // A paired computer is what a chat starts on; with none, the menu offers pairing.
                onNewChat={data.hostCatalog.length > 0 ? newChat.show : undefined}
                choosing={
                  choosing
                    ? {
                        canStart: newChat.picked !== undefined,
                        starting: newChat.starting,
                        onStart: () => void newChat.start(),
                        onCancel: hideNewChat
                      }
                    : null
                }
                onHeightChange={setMenuBarHeight}
              />
            </HomeMenuBarUnderKeyboard>
          </View>
          {page ? (
            <MobileHomeMenuPage key={page}>
              <MobileHomeMenuPageContent
                page={page}
                data={data}
                agentHandlers={agentActions.handlers}
                bottomInset={insets.bottom}
                pageBottom={pageBottom}
                onBack={backToMenu}
                onOpenBot={openBot}
                onNewBot={canCreateBot ? openNewBot : undefined}
                onNewWorkspace={data.connectedHosts.length > 0 ? newWorkspace : undefined}
                onOpenAutomations={openMobileAutomations}
                onAutomationsHostChange={setAutomationsHostId}
                onBotsBarHeightChange={setBotsBarHeight}
                onProjectsBarHeightChange={setAgentsBarHeight}
                onOpenHost={openHost}
                onOpenHostActions={openHostActions}
                onPairDesktop={pairDesktop}
                onOpenTasks={openTasks}
              />
            </MobileHomeMenuPage>
          ) : null}
        </View>
        <MobileHomeFab
          visible={fab != null}
          accessibilityLabel={fab?.label ?? ''}
          bottom={insets.bottom + spacing.lg}
          onPress={() => fab?.onPress()}
        />
        {agentActions.sheet}
        <HomeNewBotSheet
          visible={newBotOpen}
          bots={bots}
          clientOf={clientOf}
          onClose={() => setNewBotOpen(false)}
        />
        <ActionSheetModal
          visible={actionTarget != null}
          title={actionTarget?.name}
          message={
            actionTarget
              ? [
                  [
                    actionTargetConnected && actionTargetPath
                      ? mobileConnectionPathLabel(actionTargetPath, t)
                      : null,
                    hostEndpointLabel(actionTarget.endpoint)
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  // The why behind a row's "same Wi-Fi only".
                  actionTarget.relay
                    ? null
                    : t(
                        'home.screen.sameNetworkOnly',
                        'Connects on the same Wi-Fi or Tailscale. To connect from anywhere, sign in to Orca on your computer and pair again.'
                      )
                ]
                  .filter(Boolean)
                  .join('\n')
              : undefined
          }
          actions={getHostListActionSheetActions({
            host: actionTarget,
            state: actionTarget
              ? resolveHomeHostConnectionState(
                  actionTarget.id,
                  data.hostStates[actionTarget.id],
                  data.autoConnectHostIds
                )
              : 'disconnected',
            hasEverConnected: actionTarget
              ? (data.hostLastConnected[actionTarget.id] ?? null) != null
              : false,
            onDismiss: () => setActionTarget(null),
            onReconnect: (hostId) => void forceReconnectHost?.(hostId),
            onDisconnect: disconnectHostClient,
            onDiagnostics: (hostId) =>
              data.router.push({ pathname: '/connection-log', params: { hostId } }),
            onEdit: openMobileHostEdit,
            onRemove: (host) => setConfirmRemove(host),
            t
          })}
          onClose={() => setActionTarget(null)}
        />
        <ConfirmModal
          visible={confirmRemove != null}
          title={t('home.screen.removeComputerTitle', 'Remove computer')}
          message={t(
            'home.screen.removeComputerMessage',
            'Remove “{{name}}”? You can pair it again later.',
            {
              name: confirmRemove?.name
            }
          )}
          confirmLabel={t('common.remove', 'Remove')}
          destructive
          onConfirm={() => void handleRemove()}
          onCancel={() => setConfirmRemove(null)}
        />
      </SafeAreaView>
    </GestureHandlerRootView>
  )
}

// The keyboard covers the menu's bar while the search is typed into, so the bar steps out of its way.
function HomeMenuBarUnderKeyboard(props: { focused: boolean; children: ReactNode }) {
  const styles = useThemedStyles(stylesSheet)
  const keyboardUp = useSoftKeyboard().visible
  // A keyboard above Home leaves it be.
  return <View style={props.focused && keyboardUp && styles.hidden}>{props.children}</View>
}

// The floating button's height plus its gap above the list's end.
const FAB_CLEARANCE = 56 + spacing.lg

const stylesSheet = themedStyleSheet((colors) => ({
  // Settings' grouped grey, so Home's white groups read in light.
  container: { flex: 1, backgroundColor: colors.groupedPage },
  fill: { flex: 1 },
  hidden: { display: 'none' }
}))
