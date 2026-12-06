import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { Alert } from 'react-native'
import { ActionSheetModal } from '../components/sheets/ActionSheetModal'
import { ConfirmModal } from '../components/sheets/ConfirmModal'
import { removeHostAndCloseClient } from '../host-catalog/host-removal-lifecycle'
import type { HostCatalogEntry, HostProfile } from '../host-catalog/host-profile'
import { loadHostCatalog } from '../host-catalog/host-store'
import { getHostListActionSheetActions } from '../host-list-action-sheet-actions'
import { useOpenMobileHostEdit } from '../host-screen/identity/use-open-mobile-host-edit'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { triggerError, triggerMediumImpact } from '../platform/haptics/haptics'
import {
  useDisconnectHostClient,
  useForceReconnect,
  useForgetHostClient
} from '../transport/connection/host-client-hooks'
import { mobileConnectionPathLabel } from '../transport/connection/mobile-connection-path-label'
import { resolveHomeHostConnectionState } from '../transport/hosts/home-host-auto-connect'
import { hostEndpointLabel } from '../transport/hosts/host-endpoint-label'
import type { MobileHomeData } from './use-mobile-home-data'

/** A paired computer's long-press actions on Home: its sheet, and the confirm before removing it. */
export function useHomeHostActions(data: MobileHomeData) {
  const t = useMobileTranslation()
  const openMobileHostEdit = useOpenMobileHostEdit()
  const disconnectHostClient = useDisconnectHostClient()
  const forgetHostClient = useForgetHostClient()
  const queryClient = useQueryClient()
  const forceReconnectHost = useForceReconnect()
  const [actionTarget, setActionTarget] = useState<HostProfile | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; name: string } | null>(null)

  const openHostActions = useCallback((host: HostCatalogEntry) => {
    triggerMediumImpact()
    if (host.profile) {
      setActionTarget(host.profile)
    } else {
      setConfirmRemove(host)
    }
  }, [])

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

  const actionTargetPath = actionTarget ? data.hostConnections[actionTarget.id]?.path : undefined
  const actionTargetConnected =
    actionTarget != null && data.hostStates[actionTarget.id] === 'connected'

  const overlays = (
    <>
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
          onSettings: (hostId) =>
            data.router.push({ pathname: '/computer-settings', params: { hostId } }),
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
    </>
  )
  return { openHostActions, overlays }
}
