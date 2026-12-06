import { useCallback, useState } from 'react'
import { Alert } from 'react-native'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import {
  MobileBotOptionsSheet,
  type BotHomeOpener,
  type BotOptionsTarget
} from '../../bots/MobileBotOptionsSheet'
import { botHomeWorktreeId } from '../../bots/host-bots-read'
import { triggerMediumImpact } from '../../platform/haptics/haptics'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import { useRpcClientContext } from '../../transport/connection/client-context'
import type { HomeBotRow } from './home-bot-rows'

/** Home's bot rows' long-press options. The page holds the sheet, so it stays while its list changes. */
export function useHomeBotOptions() {
  const clients = useRpcClientContext()
  const openMobileSession = useOpenMobileSession()
  const [target, setTarget] = useState<BotOptionsTarget | null>(null)
  const open = useCallback(
    (row: HomeBotRow) => {
      // A room has its own page and menu.
      if (row.kind !== 'bot') {
        return
      }
      triggerMediumImpact()
      const client = clients
        .getAllClients()
        .find((entry) => entry.hostId === row.pairedHostId)?.client
      setTarget({
        bot: row.bot,
        pairedHostId: row.pairedHostId,
        executionHost: row.executionHost,
        hostLabel: row.hostLabel,
        paired: client && client.getState() === 'connected' && !row.offline ? client : null
      })
    },
    [clients]
  )
  // In place of Home, whose bot lists span computers, so Back returns here.
  const openHome = useCallback<BotHomeOpener>(
    (opened, request) =>
      openMobileSession({
        hostId: opened.pairedHostId,
        worktreeId: botHomeWorktreeId(opened.bot),
        name: opened.bot.name,
        standalone: true,
        ...request,
        ...(opened.executionHost === LOCAL_EXECUTION_HOST_ID
          ? {}
          : { executionHost: opened.executionHost })
      }),
    [openMobileSession]
  )
  const sheet = (
    <MobileBotOptionsSheet
      target={target}
      onClose={() => setTarget(null)}
      openHome={openHome}
      reportError={(message) => Alert.alert(message)}
    />
  )
  return { open, sheet }
}
