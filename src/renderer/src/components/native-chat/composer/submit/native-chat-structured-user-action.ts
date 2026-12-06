import { emitNativeChatMessageSent } from '@/components/native-chat/telemetry/native-chat-telemetry'
import type { AgentType } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import type { NativeChatStructuredComposerTransport } from './native-chat-structured-composer-transport'

// User admission owns reveal; draft consumption belongs only to draft submission.
export function completeNativeChatStructuredUserAction(
  agent: AgentType,
  transport: NativeChatStructuredComposerTransport,
  reveal: (() => void) | undefined
): void {
  emitNativeChatMessageSent({ agent, runtime: transport.runtime })
  reveal?.()
}

/** Sends `text` as the person's message from a control other than the composer (Resolve, Get status):
 *  the composer's own send, queued or steered as a typed one would be, with its draft untouched.
 *  `onFailed` hears a refusal at once or the host's later one, which leaves the composer alone. */
export function sendNativeChatStructuredUserText(
  agent: AgentType,
  transport: NativeChatStructuredComposerTransport,
  text: string,
  onFailed?: () => void
): void {
  const admission = transport.send(text, [], {
    callerKeepsText: true,
    ...(onFailed
      ? {
          onSettled: (outcome) => {
            if (outcome === 'returned') {
              onFailed()
            }
          }
        }
      : {})
  })
  if (admission === false) {
    onFailed?.()
    return
  }
  if (admission !== true && admission !== 'queued') {
    void admission.then(
      (sent) => !sent && onFailed?.(),
      () => onFailed?.()
    )
  }
  completeNativeChatStructuredUserAction(
    agent,
    transport,
    admission === true ? transport.onSubmitted : undefined
  )
}
