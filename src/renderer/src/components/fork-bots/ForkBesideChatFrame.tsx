// A bot chat's view with, when one is shown, an agent's chat beside it (plan 11). The chat keeps its
// place in the tree whether or not the panel shows, so opening the panel never remounts it.
import { Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useBesideAgentChat } from './fork-beside-chat-store'

const ForkBesideAgentPanel = lazy(() =>
  import('./ForkBesideAgentPanel').then((module) => ({ default: module.ForkBesideAgentPanel }))
)

export function ForkBesideChatFrame({
  chatSessionId,
  isVisible,
  children
}: {
  /** The session the bot chat's tab shows. */
  chatSessionId: string
  isVisible: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const beside = useBesideAgentChat(chatSessionId)
  return (
    <div className="flex h-full min-h-0 w-full min-w-0">
      <div className="flex h-full min-h-0 min-w-0 flex-1">{children}</div>
      {beside ? (
        <Suspense fallback={null}>
          <ForkBesideAgentPanel key={beside.sessionId} entry={beside} isVisible={isVisible} />
        </Suspense>
      ) : null}
    </div>
  )
}
