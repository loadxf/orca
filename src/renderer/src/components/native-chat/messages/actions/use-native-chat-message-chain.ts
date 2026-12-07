import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { useStructuredAgentSession } from '../../session/structured/use-structured-agent-session'
import { useForkChatEarlier } from '../../conversation/projection/use-fork-chat-earlier'
import { useNativeChatMessageRedo } from './use-native-chat-message-redo'

type StructuredController = ReturnType<typeof useStructuredAgentSession>

/** The chat's controller with the records it went on from above its rows (a model switch, or an
 *  Edit or Retry in a new record), and its rows' Retry and fallback Edit. */
export function useNativeChatMessageChain(
  controller: StructuredController,
  pane: { sessionId: string; target: RuntimeClientTarget }
) {
  const { rewind } = controller
  // Drawn once the chat's own first row is loaded, so they never sit above a gap of its history.
  const messages = useForkChatEarlier(
    pane.sessionId,
    pane.target,
    controller.messages,
    controller.status === 'ready' && !controller.hasOlder
  )
  const { redo, editSurface } = useNativeChatMessageRedo({
    ...pane,
    messages,
    busy:
      controller.isWorking || controller.sendOut || controller.prompts.length > 0 || rewind.pending,
    rewind: { ...rewind, known: controller.rewindKnown },
    send: controller.send
  })
  return {
    ...controller,
    messages,
    rewind: editSurface ? { ...rewind, surface: editSurface } : rewind,
    redo
  }
}
