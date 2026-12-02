// Plan 8 (A37): search across chat history is the owner's, and the assistant's own chats may use it
// too (it reads every bot's chats, A36). Its agents and other bots still may not.
import { assertForkAppRead } from '../runtime/rpc/methods/fork-bots-read-access'
import { forkCallerOf } from '../fork-bots/fork-caller'
import type { RpcContext } from '../runtime/rpc/core'
import { assistantBotId } from './assistant-mark'

export function assertMaySearchSessions(
  context: Parameters<typeof assertForkAppRead>[0] & Pick<RpcContext, 'caller'>
): void {
  const caller = forkCallerOf(context)
  if (caller.kind === 'bot' && !caller.agent && caller.botId === assistantBotId()) {
    return
  }
  assertForkAppRead(context, 'Search across chat history')
}
