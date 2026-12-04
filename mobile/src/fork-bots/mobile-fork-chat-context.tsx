import { createContext, useContext } from 'react'
import { Keyboard } from 'react-native'
import {
  classifyActiveChatCondition,
  type ChatConditionStatus
} from '../../../src/shared/fork-bots/chat-condition-status'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { tryHandleMobileForkChatNlCommand } from './mobile-fork-chat-actions'

export type MobileForkChatContextValue = {
  client: RpcClient | null
  sessionId: string | null
  agent: string | null
  projectName: string | null
  condition: ChatConditionStatus | null
  isWorking: boolean
  showToast?: (message: string, durationMs?: number) => void
  onSwitchSession?: (sessionId: string) => void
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
    worktreeRepo?: string | null
    worktreeName?: string | null
    showToast?: (message: string, durationMs?: number) => void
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
  }
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <MobileForkChatProvider
      value={{
        client,
        sessionId,
        agent: nativeChatController.nativeChatAgent,
        projectName: controller.worktreeRepo ?? controller.worktreeName ?? null,
        isWorking: nativeChatController.nativeChatTurnActive,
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
          hasActivity: nativeChatController.nativeChatSessionLive
        }),
        showToast: controller.showToast
      }}
    >
      {children}
    </MobileForkChatProvider>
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
      onSwitchSession: chat.onSwitchSession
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
