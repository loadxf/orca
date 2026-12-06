// A bot's worker takes its instructions from the bot (or agent) that runs it. A person opening a
// worker reads its whole chat but cannot type into it, whichever window, phone or computer they use.
import type { RpcContext } from '../../rpc/core'
import { isAgentRpcCaller } from '../../rpc/callers/rpc-caller-identity'
import { namedSessions } from '../../../fork-assistant/assistant-chat-inbox'
import { NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE } from '../../../../shared/native-chat/transcript/continuation/native-chat-usage-limit-cut'

/** The commands that put a person's words or aims into a chat. Answering a question or an approval
 *  the worker raised stays open, as does continuing after a usage limit, so it is never stuck. */
const SENDS_WORDS = new Set([
  'agentSession.send',
  'agentSession.queuedMessageSend',
  'agentSession.queuedMessageUpdate',
  'agentSession.conversationCommand',
  'agentSession.threadGoal',
  'agentSession.rewind'
])

/** Continue after a usage limit: the fixed words the chat's Continue sends, bound to the cut turn. */
function continuesAfterUsageLimit(params: unknown): boolean {
  if (
    typeof params !== 'object' ||
    params === null ||
    !('usageLimitContinuationOfTurnItemId' in params) ||
    typeof params.usageLimitContinuationOfTurnItemId !== 'string' ||
    !('body' in params) ||
    typeof params.body !== 'object' ||
    params.body === null ||
    !('blocks' in params.body) ||
    !Array.isArray(params.body.blocks) ||
    params.body.blocks.length !== 1
  ) {
    return false
  }
  const [block]: unknown[] = params.body.blocks
  return (
    typeof block === 'object' &&
    block !== null &&
    'type' in block &&
    block.type === 'text' &&
    'text' in block &&
    block.text === NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE
  )
}

export const WORKER_CHAT_REFUSAL =
  'worker_chat_read_only: a worker takes its instructions from the bot that runs it, not from a person. Nothing was sent.'

export function assertNotTypingIntoWorker(
  request: { method: string; params?: unknown },
  context: Pick<RpcContext, 'caller'>,
  isWorker: (sessionId: string) => boolean
): void {
  if (
    !SENDS_WORDS.has(request.method) ||
    isAgentRpcCaller(context.caller) ||
    continuesAfterUsageLimit(request.params)
  ) {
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
