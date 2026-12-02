// `orca agent send` posts as the person. Into a bot's chat, or an agent a bot's chat started, only the
// person and that bot's own chats may post; another bot hands work over with `orca bots request`,
// which keeps the project's membership and limits (plan 8.2, 8.3).
import { forkCallerOf } from './fork-caller'
import { forkBotOfSession } from './fork-session-bot'
import type { RpcContext } from '../runtime/rpc/core'

export const FORK_SEND_NEEDS_HANDOVER = 'fork_send_needs_handover'

export async function assertForkMaySendToChat(
  context: Pick<RpcContext, 'runtime' | 'caller'>,
  sessionId: string
): Promise<void> {
  const caller = forkCallerOf(context)
  if (caller.kind === 'owner') {
    return
  }
  // Installs the lookup of a session's bot, which the bots wiring sets up with the chat host.
  await context.runtime.ensureStructuredAgentSessionHost()
  const target = forkBotOfSession(sessionId)
  if (!target || (caller.kind === 'bot' && caller.botId === target.botId)) {
    return
  }
  throw new Error(
    `${FORK_SEND_NEEDS_HANDOVER}: Agent ${sessionId} is ${target.name}'s chat. Hand work to another bot with \`orca bots request\`. Nothing was sent.`
  )
}
