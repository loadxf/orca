// A bot's worker takes its instructions from the bot (or agent) that runs it. A person opening a
// worker reads its whole chat but cannot type into it, whichever window, phone or computer they use.
import type { RpcContext } from '../../rpc/core'
import { isAgentRpcCaller } from '../../rpc/callers/rpc-caller-identity'
import { namedSessions } from '../../../fork-assistant/assistant-chat-inbox'

/** The commands that put a person's words into a chat. Answering a question or an approval the
 *  worker raised stays open, so a worker waiting on one is never stuck. */
const SENDS_WORDS = new Set([
  'agentSession.send',
  'agentSession.sendRecorded',
  'agentSession.queuedMessageSend',
  'agentSession.queuedMessageUpdate',
  'agentSession.conversationCommand',
  'agentSession.rewind'
])

export const WORKER_CHAT_REFUSAL =
  'worker_chat_read_only: a worker takes its instructions from the bot that runs it, not from a person. Nothing was sent.'

export function assertNotTypingIntoWorker(
  request: { method: string; params?: unknown },
  context: Pick<RpcContext, 'caller'>,
  isWorker: (sessionId: string) => boolean
): void {
  if (!SENDS_WORDS.has(request.method) || isAgentRpcCaller(context.caller)) {
    return
  }
  const named = namedSessions(request.params)
  if (
    named !== 'every' &&
    named.some((sessionId) => typeof sessionId === 'string' && isWorker(sessionId))
  ) {
    throw new Error(WORKER_CHAT_REFUSAL)
  }
}
