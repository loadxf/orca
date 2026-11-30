// Agents take on their bot's settings (plan 5.4, decision 9). Orca's bots wiring gives a bot's
// instructions only to chats in the bot's home; this adds, for an agent a bot's chat started, the
// bot's agent rules on every turn. The agent's bot is found from durable records (fork-session-bot).
import type {
  StructuredAgentSessionTurnContext,
  StructuredAgentSessionTurnContextPlan as TurnPlan
} from '../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { botAgentRulesNote, readBotAgentRules } from './fork-bot-agent-rules'
import { withTurnNote } from './fork-project-turn-context'
import {
  forkBotOfSession,
  installForkSessionBots,
  type ForkSessionBotDeps
} from './fork-session-bot'

type PlanReads = Pick<StructuredAgentSessionTurnContext, 'plan' | 'launchUpdate'>

/** The rules note for an agent's turn; null for a bot's own chat, any other chat, or no rules. */
export function forkAgentRulesFor(sessionId: string): string | null {
  const bot = forkBotOfSession(sessionId)
  return bot?.agent
    ? botAgentRulesNote(bot.name, readBotAgentRules(getActiveForkStore(), bot.botId))
    : null
}

function withAgentRules<T extends PlanReads>(context: T): T {
  const withRules = (sessionId: string, plan: TurnPlan | null): TurnPlan | null => {
    let note: string | null
    try {
      note = forkAgentRulesFor(sessionId)
    } catch (error) {
      // The turn goes ahead without them; the next turn tries again.
      console.warn("[fork-bots] could not read a bot's agent rules for a turn", error)
      return plan
    }
    return note === null ? plan : withTurnNote(plan, note)
  }
  const launchUpdate = context.launchUpdate
  return {
    ...context,
    plan: async (sessionId, message, held, clientMessageId) =>
      withRules(sessionId, await context.plan(sessionId, message, held, clientMessageId)),
    ...(launchUpdate
      ? {
          launchUpdate: async (sessionId: string, held?: string | null) =>
            withRules(sessionId, await launchUpdate(sessionId, held))
        }
      : {})
  }
}

/** The bots wiring with the bot's settings carried to the agents its chats start. */
export function withForkAgentSettings<W extends { turnContext: PlanReads }>(
  wiring: W,
  deps: ForkSessionBotDeps
): W {
  installForkSessionBots({
    ...deps,
    db: () => {
      try {
        return deps.db()
      } catch (error) {
        console.warn('[fork-bots] the orchestration database is not open', error)
        return null
      }
    }
  })
  return { ...wiring, turnContext: withAgentRules(wiring.turnContext) }
}

/** A terminal worker's brief with its bot's agent rules: a terminal agent has no per-turn context,
 *  so it gets them once, at start. */
export function withForkTerminalAgentRules(
  preamble: string,
  db: OrchestrationDb,
  dispatchId: string
): string {
  try {
    const creator = db.getDispatchContextById(dispatchId)?.creator_orca_session_id
    const bot = creator ? forkBotOfSession(creator) : null
    const note = bot
      ? botAgentRulesNote(bot.name, readBotAgentRules(getActiveForkStore(), bot.botId))
      : null
    return note ? `${preamble}\n\n${note}` : preamble
  } catch (error) {
    console.warn("[fork-bots] could not read a bot's agent rules for a terminal worker", error)
    return preamble
  }
}
