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
import type { AgentListRow } from '../../agents/agent-list-rows'
import type { MobileSessionRouteParams } from '../../session/mobile-session-route'
import type { HomeBotRow } from './home-bot-rows'

/** The listed bot a bot's chat belongs to, on the computer and server the chat runs on. */
function homeBotRowOfChat(rows: readonly HomeBotRow[], chat: AgentListRow): HomeBotRow | undefined {
  const bot = chat.entry.bot
  const runsOn = chat.entry.executionHost ?? LOCAL_EXECUTION_HOST_ID
  return bot
    ? rows.find(
        (row) =>
          row.kind === 'bot' &&
          row.bot.id === bot.id &&
          row.pairedHostId === chat.hostId &&
          row.executionHost === runsOn
      )
    : undefined
}

/** Home's bot rows' long-press options. The page holds the sheet, so it stays while its list changes. */
export function useHomeBotOptions(
  /** Where a chat it starts opens; the menu drawer hands it to Home. */
  openSession?: (params: MobileSessionRouteParams) => void
) {
  const clients = useRpcClientContext()
  const openMobileSession = useOpenMobileSession()
  const openChat = openSession ?? openMobileSession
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
      openChat({
        hostId: opened.pairedHostId,
        worktreeId: botHomeWorktreeId(opened.bot),
        name: opened.bot.name,
        standalone: true,
        ...request,
        ...(opened.executionHost === LOCAL_EXECUTION_HOST_ID
          ? {}
          : { executionHost: opened.executionHost })
      }),
    [openChat]
  )
  // A bot's chat's options include its bot's, when that bot is listed.
  const ofChat = useCallback(
    (rows: readonly HomeBotRow[], chat: AgentListRow) => {
      const row = homeBotRowOfChat(rows, chat)
      return row ? () => open(row) : null
    },
    [open]
  )
  const sheet = (
    <MobileBotOptionsSheet
      target={target}
      onClose={() => setTarget(null)}
      openHome={openHome}
      reportError={(message) => Alert.alert(message)}
    />
  )
  return { open, ofChat, sheet }
}
