import { useLayoutEffect, useMemo, type ComponentProps } from 'react'
import { useMobileForkChatContext } from '../../fork-bots/mobile-fork-chat-context'
import { MobileNativeChatOverlay } from './MobileNativeChatOverlay'
import {
  MobileNativeChatRedoContext,
  placeMobileChatMove,
  useMobileNativeChatChain
} from './transcript/message-actions/use-mobile-native-chat-chain'

/** The chat with the records it went on from above its own rows, and its rows' Edit and Retry. */
export function MobileNativeChatChainedOverlay(
  props: ComponentProps<typeof MobileNativeChatOverlay>
): React.JSX.Element | null {
  const { controller } = props
  const chat = useMobileForkChatContext()
  const session = controller.nativeChatSession
  const { chatDraftKey, showNativeChat } = controller
  const chain = useMobileNativeChatChain({
    chat,
    agent: controller.nativeChatAgent,
    draftKey: chatDraftKey,
    messages: session.messages,
    // Once the chat's own first row is loaded, so they never flash above unloaded history.
    startLoaded: session.status === 'ready' && !session.hasMore,
    busy: controller.nativeChatTurnActive,
    rewind: controller.nativeChatRewind,
    send: controller.handleNativeChatSend
  })
  const chained = useMemo(
    () => ({
      ...controller,
      nativeChatSession: { ...session, messages: chain.messages },
      nativeChatRewind: chain.rewind
    }),
    [controller, session, chain.messages, chain.rewind]
  )
  // Edit or Retry in a new record: what it carried waits for that chat's composer.
  const sessionId = chat?.sessionId ?? null
  useLayoutEffect(() => {
    if (showNativeChat && chatDraftKey) {
      placeMobileChatMove(sessionId, chatDraftKey)
    }
  }, [chatDraftKey, sessionId, showNativeChat])
  return (
    <MobileNativeChatRedoContext.Provider value={chain.redo}>
      <MobileNativeChatOverlay {...props} controller={chained} />
    </MobileNativeChatRedoContext.Provider>
  )
}
