import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { RouteBot } from '../../bots/use-route-bot'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { ConnectionState } from '../../transport/connection/connection-state'
import {
  MobileNativeChatBotIdentityContext,
  MobileNativeChatBotWaitsContext
} from './mobile-native-chat-bot-identity'
import { waitHostRead } from '../../../../src/shared/automations/automation-chat-row'
import { useMobileBotChatIdentity } from './use-mobile-bot-chat-identity'
import {
  MobileSlackMirrorContext,
  useMobileSlackMirror
} from './slack-mirror/use-mobile-slack-mirror'
import { MobileSlackMirrorSheet } from './slack-mirror/MobileSlackMirrorSheet'
import { MobileForkChatSessionScope } from '../../fork-bots/mobile-fork-chat-context'
import type { WorkerDockEntry } from '../../../../src/shared/orchestration/dock/worker-dock'
import type { MobileStructuredBackgroundTasks } from './input/tasks/use-mobile-structured-background-tasks'
import type { StructuredSessionOpenSource } from '../../../../src/shared/agent-session/view/open-structured-agent-session'
import type { MobileSessionItemLink } from '../mobile-session-item-target'

/** Gives the open chat its bot's identity: the route's bot, for the chat sessions it owns. */
export function MobileSessionBotIdentity({
  controller,
  children
}: {
  controller: {
    routeBot: RouteBot | null
    client: RpcClient | null
    hostId: string
    worktreeId: string
    openNativeSession: (source: StructuredSessionOpenSource) => Promise<unknown>
    connState: ConnectionState
    activeSessionTab?: {
      type: string
      sessionId?: string | null
      listedWorking?: true
      childNeedsYou?: true
    } | null
    worktreeRepo?: string | null
    worktreeName?: string | null
    showToast?: (message: string, durationMs?: number) => void
    chatPanel?: MobileSessionItemLink['chatPanel']
    nativeChatController?: {
      nativeChatAgent: string | null
      nativeChatTurnActive: boolean
      nativeChatAwaitingInput: unknown
      nativeChatAsk: unknown
      nativeChatUsageLimit: unknown
      nativeChatUnresolvedFailureRows: ReadonlySet<string>
      nativeChatLatestTurnStopped: boolean
      nativeChatSessionLive: boolean
      nativeChatBackgroundTasks?: MobileStructuredBackgroundTasks | null
      nativeChatWorkerDock?: readonly WorkerDockEntry[]
      nativeChatWorkerApprovals?: { open: readonly unknown[] }
    }
  }
  children: ReactNode
}): React.JSX.Element {
  const tab = controller.activeSessionTab
  const chatSessionId = tab?.type === 'agent-session' ? (tab.sessionId ?? null) : null
  const turnBot = useMobileBotChatIdentity(
    controller.routeBot,
    controller.client,
    controller.connState,
    chatSessionId
  )
  const activity = controller.routeBot?.activity ?? null
  const turnBotId = turnBot?.botId ?? null
  const waits = useMemo(
    () => (turnBotId ? waitHostRead(turnBotId, activity) : null),
    [turnBotId, activity]
  )
  const [sheetOpen, setSheetOpen] = useState(false)
  const openSheet = useCallback(() => setSheetOpen(true), [])
  // Only a chat this bot owns can be its Slack thread's.
  const slackMirror = useMobileSlackMirror(
    turnBot ? (controller.routeBot?.bot ?? null) : null,
    controller.client,
    controller.connState,
    chatSessionId,
    openSheet
  )
  return (
    <MobileNativeChatBotIdentityContext.Provider value={turnBot}>
      <MobileNativeChatBotWaitsContext.Provider value={waits}>
        <MobileSlackMirrorContext.Provider value={slackMirror}>
          {controller.nativeChatController ? (
            <MobileForkChatSessionScope
              client={controller.client}
              sessionId={chatSessionId}
              controller={controller}
              nativeChatController={controller.nativeChatController}
            >
              {children}
            </MobileForkChatSessionScope>
          ) : (
            children
          )}
          <MobileSlackMirrorSheet
            mirror={slackMirror}
            open={sheetOpen && slackMirror !== null}
            onClose={() => setSheetOpen(false)}
          />
        </MobileSlackMirrorContext.Provider>
      </MobileNativeChatBotWaitsContext.Provider>
    </MobileNativeChatBotIdentityContext.Provider>
  )
}
