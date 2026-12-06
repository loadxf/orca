import { createContext, useContext } from 'react'
import type { ChatConditionStatus } from '../../../../shared/fork-bots/chat-condition-status'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type ForkChatComposerContextValue = {
  sessionId: string
  target: RuntimeClientTarget
  agent: string
  worktreeId?: string
  condition: ChatConditionStatus | null
  isWorking: boolean
  onArchived?: () => void
  /** Asks the chat to fix what stopped or failed its last run. */
  onResolve?: () => void
  /** Sends `text` as the person's message, as the composer would; false or a throw when refused. */
  sendText?: (text: string) => boolean | Promise<boolean>
  /** The chat's goal, which Get status names. */
  goal?: string
}

const ForkChatComposerContext = createContext<ForkChatComposerContextValue | null>(null)

export function ForkChatComposerProvider({
  value,
  children
}: {
  value: ForkChatComposerContextValue
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <ForkChatComposerContext.Provider value={value}>{children}</ForkChatComposerContext.Provider>
  )
}

export function useForkChatComposerContext(): ForkChatComposerContextValue | null {
  return useContext(ForkChatComposerContext)
}
