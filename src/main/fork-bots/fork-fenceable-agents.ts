// Decision 27: a bot with restricted memory sharing starts only agents Orca can fence, so an agent can
// never read what its bot may not. Today that is a Claude Code chat on this computer, which gets its
// bot's file fence at launch (fork-memory-fence.ts); Codex, other agents, terminal agents and agents
// on another computer are refused with the reason.
import type { OrchestrationEntryCaller } from '../runtime/orchestration/addressing/orchestration-caller-identity'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { withForkCodexPlugins } from './fork-bot-plugins'
import { readBotMemoryAgentsOn, readBotMemorySharing } from './fork-memory-sharing'
import { forkBotOfSession } from './fork-session-bot'

export const FORK_AGENT_NOT_FENCEABLE = 'fork_agent_not_fenceable'

const REASON =
  "this bot's memory sharing is restricted, so it can start only Claude Code chat agents on this computer, which Orca can keep out of other bots' memory"

/** Whether the bot's sharing limits the agents it may start: any setting but "all bots", or not
 *  sharing with the agents it starts. */
export function forkBotSharingRestricted(store: ForkStore, botId: string): boolean {
  return readBotMemorySharing(store, botId).mode !== 'all' || !readBotMemoryAgentsOn(store, botId)
}

export type ForkAgentStart = {
  /** The agent named for the start; absent leaves the choice to Orca's settings. */
  agent?: string
  mode: 'structured' | 'terminal'
  remote: boolean
}

/** Refuses a start a restricted bot may not make; any other start goes ahead. */
export function assertForkFenceableStart(restricted: boolean, start: ForkAgentStart): void {
  if (!restricted) {
    return
  }
  if (start.remote) {
    throw new Error(`${FORK_AGENT_NOT_FENCEABLE}: ${REASON}. Drop --on.`)
  }
  if (start.agent !== 'claude') {
    throw new Error(
      `${FORK_AGENT_NOT_FENCEABLE}: ${REASON}. ${start.agent ? `${start.agent} cannot be fenced; ` : ''}start it with --agent claude.`
    )
  }
  if (start.mode !== 'structured') {
    throw new Error(
      `${FORK_AGENT_NOT_FENCEABLE}: ${REASON}. A terminal agent cannot be fenced; start a chat agent (no --terminal).`
    )
  }
}

/** `orchestration worker-start` from a bot's chat, or from an agent a bot's chat started. */
export function assertForkWorkerStartFenceable(
  caller: OrchestrationEntryCaller | undefined,
  start: ForkAgentStart
): void {
  const sessionId = caller && caller.kind !== 'peer' ? caller.sessionId : null
  const bot = sessionId ? forkBotOfSession(sessionId) : null
  if (bot) {
    assertForkFenceableStart(forkBotSharingRestricted(getActiveForkStore(), bot.botId), start)
  }
}

/** A launch of an agent that cannot be fenced, as a last stop: refused when a restricted bot's chat
 *  started it, by any path. */
export function assertForkUnfencedLaunchAllowed(sessionId: string, agent: string): void {
  const bot = forkBotOfSession(sessionId)
  if (bot?.agent && forkBotSharingRestricted(getActiveForkStore(), bot.botId)) {
    throw new Error(`${FORK_AGENT_NOT_FENCEABLE}: ${REASON}; ${agent} cannot be fenced.`)
  }
}

/** A Codex launch's thread config with its bot's plugin switch; refused for a restricted bot's agent. */
export function withForkCodexAgentLaunch(
  sessionId: string,
  threadConfig: Record<string, unknown> | null
): ReturnType<typeof withForkCodexPlugins> {
  assertForkUnfencedLaunchAllowed(sessionId, 'Codex')
  return withForkCodexPlugins(sessionId, threadConfig)
}
