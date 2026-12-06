// Settings › a computer › Plugins, as the desktop's Settings › Plugins: the plugin system's switch, then
// each Orca plugin installed on that computer with its switch. Turning on one that runs code shows what
// it may do first, and the computer takes it only with that approval's fingerprint. Only a phone marked
// as yours changes these; install, update and remove stay on the computer.
import { useCallback, useState } from 'react'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { isPluginEnabled } from '../../../../src/shared/plugins/plugin-enabled-status'
import { TransientToast, useTransientToast } from '../../components/feedback/TransientToast'
import { mobileForkActionErrorText } from '../../fork-bots/mobile-fork-chat-actions'
import { SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useBackClaim } from '../../navigation/use-back-claim'
import { hostReadClient } from '../../query/host-read-client'
import { isMobileMethodUnavailableError } from '../../transport/rpc/mobile-method-unavailable'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { SettingsReadPending } from '../SettingsReadPending'
import { SettingsEmptyRow, SettingsScreen, SettingsSection } from '../settings-screen-frame'
import { useSettingsHostRead } from '../use-settings-host-read'
import { ComputerNotFound } from './ComputerNotFound'
import { ComputerPluginApproval } from './ComputerPluginApproval'
import {
  computerPluginEnabledWrite,
  computerPluginSystemRead,
  computerPluginSystemWrite,
  computerPluginsRead,
  pluginApprovalOf,
  type PhoneOrcaPlugin,
  type PhonePluginApproval
} from './computer-settings-operations'
import { useSettingsComputer } from './use-computer-settings'

type Translate = ReturnType<typeof useMobileTranslation>

type ComputerPlugins =
  | { kind: 'update-needed' }
  | { kind: 'ready'; systemEnabled: boolean; plugins: PhoneOrcaPlugin[] }

async function readComputerPlugins(client: RpcClient): Promise<ComputerPlugins> {
  const reader = hostReadClient(client)
  const systemReply = await computerPluginSystemRead.request(reader)
  if (
    !systemReply.ok &&
    isMobileMethodUnavailableError(systemReply.error.code, systemReply.error.message)
  ) {
    return { kind: 'update-needed' }
  }
  const system = computerPluginSystemRead.interpret(systemReply)
  const plugins = computerPluginsRead.interpret(await computerPluginsRead.request(reader))
  return { kind: 'ready', systemEnabled: system.enabled, plugins }
}

function pluginDetail(t: Translate, plugin: PhoneOrcaPlugin): string {
  const state = plugin.blockedByKillList
    ? t('settings.computer.pluginBlocked', 'Blocked')
    : plugin.status === 'pending'
      ? t('settings.computer.pluginReview', 'Needs review')
      : plugin.status === 'errored'
        ? t('settings.computer.pluginError', 'Error')
        : plugin.status === 'invalid'
          ? t('settings.computer.pluginInvalid', 'Invalid')
          : null
  return [plugin.publisher, plugin.version, state].filter(Boolean).join(' · ')
}

export function ComputerPluginsScreen({ hostId }: { hostId: string }) {
  const t = useMobileTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { host, unknown, client, online } = useSettingsComputer(hostId)
  // Read again on each reconnect, and after each change.
  const read = useSettingsHostRead(online ? client : null, readComputerPlugins, String(online))
  const { message, showToast } = useTransientToast()
  const [busy, setBusy] = useState(false)
  const [approval, setApproval] = useState<PhonePluginApproval | null>(null)
  useBackClaim(
    approval
      ? () => {
          setApproval(null)
          return true
        }
      : null
  )
  const { retry } = read
  const failed = useCallback(
    (error: unknown) =>
      showToast(
        mobileForkActionErrorText(
          error,
          t('settings.computer.saveFailed', 'Couldn’t save. Try again.'),
          t
        )
      ),
    [showToast, t]
  )

  const setEnabled = async (pluginKey: string, enabled: boolean, approvalFingerprint?: string) => {
    if (!client) {
      return
    }
    setBusy(true)
    try {
      const outcome = await computerPluginEnabledWrite.request(
        client,
        { pluginKey, enabled, ...(approvalFingerprint ? { approvalFingerprint } : {}) },
        { failWhenDisconnected: true }
      )
      const asks = outcome.ok ? null : pluginApprovalOf(outcome.error)
      if (asks) {
        setApproval(asks)
        return
      }
      computerPluginEnabledWrite.interpret(outcome)
      setApproval(null)
    } catch (error) {
      failed(error)
    } finally {
      setBusy(false)
      retry()
    }
  }
  const setSystemEnabled = async (enabled: boolean) => {
    if (!client) {
      return
    }
    setBusy(true)
    try {
      computerPluginSystemWrite.interpret(
        await computerPluginSystemWrite.request(client, { enabled }, { failWhenDisconnected: true })
      )
    } catch (error) {
      failed(error)
    } finally {
      setBusy(false)
      retry()
    }
  }

  const state = read.value
  let body
  if (unknown) {
    body = <ComputerNotFound />
  } else if (approval) {
    body = (
      <ComputerPluginApproval
        approval={approval}
        busy={busy}
        onApprove={() => void setEnabled(approval.pluginKey, true, approval.approvalFingerprint)}
        onCancel={() => setApproval(null)}
      />
    )
  } else if (!online) {
    body = (
      <SettingsSection first>
        <SettingsEmptyRow>
          {t('settings.computer.offlineShort', 'This computer is offline.')}
        </SettingsEmptyRow>
      </SettingsSection>
    )
  } else if (!state) {
    body = (
      <SettingsSection first>
        <SettingsReadPending
          read={read}
          loading={t('settings.computer.pluginsLoading', 'Reading plugins…')}
          failed={t('settings.computer.pluginsFailed', 'Couldn’t read this computer’s plugins.')}
        />
      </SettingsSection>
    )
  } else if (state.kind === 'update-needed') {
    body = (
      <SettingsSection first>
        <SettingsEmptyRow>
          {t(
            'settings.computer.pluginsUpdate',
            'Update Orca on {{computer}} to change its plugins from the phone.',
            { computer: host?.name ?? '' }
          )}
        </SettingsEmptyRow>
      </SettingsSection>
    )
  } else {
    body = (
      <>
        <SettingsSection
          first
          footer={
            state.systemEnabled
              ? undefined
              : t(
                  'settings.computer.pluginSystemOff',
                  'Plugins are off on this computer, so none of them runs. Turn them on to use one.'
                )
          }
        >
          <SwitchRow
            label={t('settings.computer.pluginSystem', 'Use plugins')}
            value={state.systemEnabled}
            disabled={busy}
            onChange={(on) => void setSystemEnabled(on)}
          />
        </SettingsSection>
        <SettingsSection
          footer={t(
            'settings.computer.pluginsFooter',
            'Orca plugins on {{computer}}. Install, update and remove them in Orca on that computer.',
            { computer: host?.name ?? '' }
          )}
        >
          {state.plugins.length === 0 ? (
            <SettingsEmptyRow>
              {t('settings.computer.noPlugins', 'No plugins are installed on this computer.')}
            </SettingsEmptyRow>
          ) : (
            state.plugins.map((plugin) => {
              const on = isPluginEnabled(plugin)
              return (
                <SwitchRow
                  key={plugin.pluginKey}
                  label={plugin.name}
                  detail={pluginDetail(t, plugin)}
                  value={on}
                  disabled={
                    busy ||
                    !state.systemEnabled ||
                    plugin.status === 'invalid' ||
                    Boolean(plugin.blockedByKillList) ||
                    (on && plugin.requiredByTeam === true)
                  }
                  onChange={(next) => void setEnabled(plugin.pluginKey, next)}
                />
              )
            })
          )}
        </SettingsSection>
      </>
    )
  }

  return (
    <SettingsScreen
      title={t('settings.computer.plugins', 'Plugins')}
      onBack={() => (approval ? setApproval(null) : router.back())}
      overlays={<TransientToast message={message} bottomInset={insets.bottom} />}
    >
      {body}
    </SettingsScreen>
  )
}
