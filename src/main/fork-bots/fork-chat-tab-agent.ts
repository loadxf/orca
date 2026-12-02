// A bot chat's tab names the agent its record runs, which after "Continue with another model" (plan
// 5.7) is not always the bot's.
import type { Bot } from '../../shared/bot-types'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'

export function forkChatTabAgent(sessionId: string, botAgent: Bot['agent']): string {
  return (
    getStructuredAgentSessionHost()?.deps.store.getConversation(sessionId)?.provider ?? botAgent
  )
}
