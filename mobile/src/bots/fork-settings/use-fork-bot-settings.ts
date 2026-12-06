import { useCallback, useState } from 'react'
import { mobileForkActionErrorText } from '../../fork-bots/mobile-fork-chat-actions'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { hostReadClient } from '../../query/host-read-client'
import { useSettingsHostRead, type SettingsHostRead } from '../../settings/use-settings-host-read'
import { isMobileMethodUnavailableError } from '../../transport/rpc/mobile-method-unavailable'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import {
  forkBotsSettingsRead,
  sendForkBotSetting,
  type ForkBotSettingChange,
  type PhoneForkBotsSettings
} from './fork-bot-settings-operations'

type ForkBotsSettingsRead =
  | { kind: 'settings'; settings: PhoneForkBotsSettings }
  | { kind: 'unavailable' }

async function readForkBotsSettings(client: RpcClient): Promise<ForkBotsSettingsRead> {
  const reply = await forkBotsSettingsRead.request(hostReadClient(client))
  // A desktop older than the phone's owner settings refuses the read; the page asks for an update.
  if (!reply.ok && isMobileMethodUnavailableError(reply.error.code, reply.error.message)) {
    return { kind: 'unavailable' }
  }
  return { kind: 'settings', settings: forkBotsSettingsRead.interpret(reply) }
}

export type ForkBotSettingWrite = <Method extends ForkBotSettingChange['method']>(
  change: ForkBotSettingChange<Method>
) => Promise<boolean>

export type ForkBotSettingsState = {
  /** Null until read, and when the host has none (a host without the fork, or a read that failed). */
  settings: PhoneForkBotsSettings | null
  /** The computer is too old to serve these settings to phones. */
  unavailable: boolean
  /** The read itself, for its error and Retry. */
  read: SettingsHostRead<unknown>
  write: ForkBotSettingWrite
  busy: boolean
}

/** The bot host's owner settings, read as Settings opens and with each route read; a write reads
 *  them again, and a refusal (a phone not marked as the owner's) shows as a toast. */
export function useForkBotSettings(
  client: RpcClient | null,
  enabled: boolean,
  reads: number,
  showToast: (message: string, durationMs?: number) => void
): ForkBotSettingsState {
  const t = useMobileTranslation()
  const [busy, setBusy] = useState(false)
  const [writes, setWrites] = useState(0)
  // A failed read keeps the last good one: a dropped connection shouldn't hide the rows.
  const read = useSettingsHostRead(
    enabled ? client : null,
    readForkBotsSettings,
    `${reads}:${writes}`
  )
  const settings = read.value?.kind === 'settings' ? read.value.settings : null

  const write = useCallback<ForkBotSettingWrite>(
    async (change) => {
      if (!client) {
        return false
      }
      setBusy(true)
      try {
        await sendForkBotSetting(client, change)
        return true
      } catch (error) {
        showToast(
          mobileForkActionErrorText(
            error,
            t('bots.forkSettings.saveFailed', 'Couldn’t save. Try again.'),
            t
          ),
          2400
        )
        return false
      } finally {
        setBusy(false)
        // What shows may be what the host refused over (a bot deleted since): read it again.
        setWrites((count) => count + 1)
      }
    },
    [client, showToast, t]
  )

  return { settings, unavailable: read.value?.kind === 'unavailable', read, write, busy }
}
