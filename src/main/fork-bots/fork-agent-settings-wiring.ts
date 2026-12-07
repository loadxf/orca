// Agents take on their bot's settings (plan 5.4, decision 9). Orca's bots wiring gives a bot's
// instructions only to chats in the bot's home; this adds, for an agent a bot's chat started, the
// bot's agent rules on every turn and its skills at launch. The agent's bot is found from durable
// records (fork-session-bot).
import type {
  StructuredAgentSessionTurnContext,
  StructuredAgentSessionTurnContextPlan as TurnPlan
} from '../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { Bot } from '../../shared/bot-types'
import type { Repo } from '../../shared/repository/repo-types'
import { NO_LINKED_SKILLS, type LinkedSkills } from '../native-chat/native-chat-skill-roots'
import { forkAgentLinkedSkills } from './fork-agent-skills'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { botAgentRulesNote, readBotAgentRules } from './fork-bot-agent-rules'
import { withTurnNote, type ForkBriefingStore } from './fork-project-turn-context'
import { installForkFenceHost } from './fork-memory-fence'
import { withChatSeed } from './fork-chat-seed-turn'
import { readBotMemoryAgentsOn } from './fork-memory-sharing'
import {
  forkBotOfSession,
  installForkSessionBots,
  type ForkSessionBotDeps
} from './fork-session-bot'

type PlanReads = Pick<StructuredAgentSessionTurnContext, 'plan' | 'launchUpdate'>
type LinkedSkillsRead = (record: AgentSessionRecord) => Promise<LinkedSkills>
type InstructionsRead = (
  record: AgentSessionRecord,
  launchDirectory: string,
  linkedSkills: string | null,
  eachStart: boolean
) => Promise<string | null>
type ForkWiring = {
  turnContext: PlanReads
  resolveSessionLinkedSkills: LinkedSkillsRead
  prepareSessionLinkedSkills: LinkedSkillsRead
  resolveSessionInstructions: InstructionsRead
}

/** An agent whose bot keeps its agents out of its memory (plan 9.1). */
function keptFromItsBotsMemory(sessionId: string): boolean {
  const bot = forkBotOfSession(sessionId)
  return bot?.agent === true && !readBotMemoryAgentsOn(getActiveForkStore(), bot.botId)
}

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
export function withForkAgentSettings<W extends ForkWiring>(
  wiring: W,
  deps: Omit<ForkSessionBotDeps, 'bots'> & {
    bots: () => readonly Bot[]
    repos: () => readonly Repo[]
    orcaStore: () => ForkBriefingStore
  }
): W {
  const agentBot = (record: AgentSessionRecord): Bot | null => {
    try {
      const found = forkBotOfSession(record.sessionId)
      return found?.agent ? (deps.bots().find((bot) => bot.id === found.botId) ?? null) : null
    } catch (error) {
      console.warn("[fork-bots] could not tell a session's bot at launch", error)
      return null
    }
  }
  /** An agent's launch loads its bot's skills; any other session's goes as before. */
  const skillsOf =
    (inner: LinkedSkillsRead): LinkedSkillsRead =>
    async (record) => {
      const bot = agentBot(record)
      if (!bot) {
        return inner(record)
      }
      try {
        return await forkAgentLinkedSkills(bot, deps.repos())
      } catch (error) {
        // The agent starts without them, as a bot chat does when its folder can't be prepared.
        console.warn(
          "[fork-bots] an agent's skills from its bot could not be linked",
          bot.id,
          error
        )
        return NO_LINKED_SKILLS
      }
    }
  installForkFenceHost({ orcaStore: deps.orcaStore, bots: deps.bots })
  // A database that cannot open throws through the lookup: read as "no worker run", an agent would
  // pass as no bot's and start unfenced.
  installForkSessionBots(deps)
  return {
    ...wiring,
    turnContext: withChatSeed(withAgentRules(wiring.turnContext)),
    // A bot's preamble carries its MEMORY.md, and its turns its memory's changes: an agent kept out
    // of that memory, run in the bot's home, gets neither, as an agent run elsewhere does.
    resolveSessionInstructions: async (record, ...rest) =>
      keptFromItsBotsMemory(record.sessionId)
        ? null
        : wiring.resolveSessionInstructions(record, ...rest),
    resolveSessionLinkedSkills: skillsOf(wiring.resolveSessionLinkedSkills),
    prepareSessionLinkedSkills: skillsOf(wiring.prepareSessionLinkedSkills)
  }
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
