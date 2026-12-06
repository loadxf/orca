import { createContext, useContext } from 'react'
import { Keyboard } from 'react-native'
import {
  classifyActiveChatCondition,
  type ChatChildWork,
  type ChatConditionStatus
} from '../../../src/shared/fork-bots/chat-condition-status'
import {
  backgroundTasksChildWork,
  mergeChatChildWork,
  workerDockChildWork
} from '../../../src/shared/fork-bots/chat-child-work'
import type { WorkerDockEntry } from '../../../src/shared/orchestration/dock/worker-dock'
import type { MobileStructuredBackgroundTasks } from '../session/native-chat/input/tasks/use-mobile-structured-background-tasks'
import type { StructuredSessionOpenSource } from '../../../src/shared/agent-session/view/open-structured-agent-session'
import { chatPaneKey } from '../../../src/shared/agent-session/view/chat-pane-address'
import { folderWorkspaceKey } from '../../../src/shared/workspace/identity/workspace-scope'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import type { ConnectionState } from '../transport/connection/connection-state'
import {
  tryHandleMobileForkChatNlCommand,
  type MobileForkChatOpenTarget
} from './mobile-fork-chat-actions'

export type MobileForkChatContextValue = {
  client: RpcClient | null
  hostId?: string
  sessionId: string | null
  agent: string | null
  projectName: string | null
  condition: ChatConditionStatus | null
  isWorking: boolean
  showToast?: (message: string, durationMs?: number) => void
  /** Opens where a switch or handoff left the conversation. */
  openChat?: (target: MobileForkChatOpenTarget) => void
}

const MobileForkChatContext = createContext<MobileForkChatContextValue | null>(null)

export function MobileForkChatProvider({
  value,
  children
}: {
  value: MobileForkChatContextValue
  children: React.ReactNode
}): React.JSX.Element {
  return <MobileForkChatContext.Provider value={value}>{children}</MobileForkChatContext.Provider>
}

export function MobileForkChatSessionScope({
  client,
  sessionId,
  controller,
  nativeChatController,
  children
}: {
  client: RpcClient | null
  sessionId: string | null
  controller: {
    hostId: string
    worktreeId: string
    worktreeRepo?: string | null
    worktreeName?: string | null
    showToast?: (message: string, durationMs?: number) => void
    openNativeSession: (source: StructuredSessionOpenSource) => Promise<unknown>
    /** The desktop list's word on this chat's workers in any workspace. */
    activeSessionTab?: { listedWorking?: true; childNeedsYou?: true } | null
    connState?: ConnectionState
  }
  nativeChatController: {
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
  children: React.ReactNode
}): React.JSX.Element {
  const openMobileSession = useOpenMobileSession()
  const { hostId, worktreeId, openNativeSession } = controller
  // A switch continues in this workspace, so it opens as a tab; a handoff lands in the bot's folder.
  const openChat = (target: MobileForkChatOpenTarget): void => {
    if (target.kind === 'chat') {
      void openNativeSession({
        kind: 'history',
        structuredSession: { sessionId: target.sessionId, workspaceId: worktreeId }
      })
      return
    }
    openMobileSession({
      hostId,
      worktreeId: folderWorkspaceKey(target.folderWorkspaceId),
      paneKey: chatPaneKey(target.sessionId)
    })
  }
  // A disconnected tab's marks are what the desktop last said, not what its workers do now.
  const listed = controller.connState === 'connected' ? controller.activeSessionTab : null
  const childWork = mergeChatChildWork(
    mobileChatChildWork(nativeChatController),
    listed?.childNeedsYou ? 'needs-you' : listed?.listedWorking ? 'working' : null
  )
  return (
    <MobileForkChatProvider
      value={{
        client,
        hostId,
        sessionId,
        openChat,
        agent: nativeChatController.nativeChatAgent,
        projectName: controller.worktreeRepo ?? controller.worktreeName ?? null,
        // Live workers or subagents keep the chat from being finished.
        isWorking: nativeChatController.nativeChatTurnActive || childWork !== null,
        condition: classifyActiveChatCondition({
          isWorking: nativeChatController.nativeChatTurnActive,
          hasPendingPrompt:
            nativeChatController.nativeChatAwaitingInput !== null ||
            nativeChatController.nativeChatAsk !== null,
          hasIssue: Boolean(
            nativeChatController.nativeChatUsageLimit ||
            nativeChatController.nativeChatUnresolvedFailureRows.size > 0 ||
            nativeChatController.nativeChatLatestTurnStopped
          ),
          hasActivity: nativeChatController.nativeChatSessionLive,
          childWork
        }),
        showToast: controller.showToast
      }}
    >
      {children}
    </MobileForkChatProvider>
  )
}

/** The chat's subagents strip and its dispatched workers, as the composer shows them above it. */
export function mobileChatChildWork(chat: {
  nativeChatBackgroundTasks?: MobileStructuredBackgroundTasks | null
  nativeChatWorkerDock?: readonly WorkerDockEntry[]
  nativeChatWorkerApprovals?: { open: readonly unknown[] }
}): ChatChildWork {
  const background = chat.nativeChatBackgroundTasks
  return mergeChatChildWork(
    backgroundTasksChildWork(
      background?.view ?? null,
      background?.rowContext.transportObservation === 'live'
    ),
    // The host's dock never says a worker waits on you; its open approval does.
    workerDockChildWork(
      (chat.nativeChatWorkerDock ?? []).map((row) => row.state),
      (chat.nativeChatWorkerApprovals?.open.length ?? 0) > 0
    )
  )
}

export function useMobileForkChatContext(): MobileForkChatContextValue | null {
  return useContext(MobileForkChatContext)
}

export function useMobileForkChatNlConsumer(args: {
  disabled: boolean
  onConsumed: () => void
}): (text: string, keepFocus: boolean) => Promise<boolean> {
  const chat = useMobileForkChatContext()
  return async (text: string, keepFocus: boolean): Promise<boolean> => {
    if (args.disabled || !chat?.client || !chat.sessionId) {
      return false
    }
    const handled = await tryHandleMobileForkChatNlCommand({
      client: chat.client,
      sessionId: chat.sessionId,
      text,
      showToast: chat.showToast,
      openChat: chat.openChat
    })
    if (handled) {
      args.onConsumed()
      if (!keepFocus) {
        Keyboard.dismiss()
      }
    }
    return handled
  }
}
