// Decision 27: a bot with restricted memory sharing starts only agents Orca can fence, so an agent can
// never read what its bot may not. Today that is a Claude Code chat on this computer, which gets its
// bot's file fence at launch (fork-memory-fence.ts); Codex, other agents, terminal agents and agents
// on another computer are refused with the reason.
import type { OrchestrationEntryCaller } from '../runtime/orchestration/addressing/orchestration-caller-identity'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { withForkCodexPlugins } from './fork-bot-plugins'
import { readBotMemoryAgentsOn, readBotMemorySharing } from './fork-memory-sharing'
import { forkBotOfSession } from './fork-session-bot'
import { forkCallerOf, type ForkCaller } from './fork-caller'
import type { RpcContext } from '../runtime/rpc/core'
import { AgentLaunchSurfaceUnavailableError } from '../agent-launch/agent-launch-surface-refusal'
import { withAssistantCodexAppsOff } from '../fork-assistant/assistant-provider-tools'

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

/** Whether a start is made for a restricted bot: the bot its caller token proves, or the bot of the
 *  chat the call names. A named chat is only a claim, so it can add a refusal but never lift one. */
function forkStarterRestricted(
  caller: ForkCaller,
  named: OrchestrationEntryCaller | undefined
): boolean {
  const namedSession = named && named.kind !== 'peer' ? named.sessionId : null
  const bots = [
    caller.kind === 'bot' ? caller.botId : null,
    namedSession ? forkBotOfSession(namedSession)?.botId : null
  ].filter((botId): botId is string => Boolean(botId))
  return bots.some((botId) => forkBotSharingRestricted(getActiveForkStore(), botId))
}

/** `orchestration worker-start` from a bot's chat, or from an agent a bot's chat started. */
export function assertForkWorkerStartFenceable(
  caller: ForkCaller,
  named: OrchestrationEntryCaller | undefined,
  start: ForkAgentStart
): void {
  assertForkFenceableStart(forkStarterRestricted(caller, named), start)
}

type ForkAgentLaunch = { agent: string; mode: ForkAgentStart['mode'] }

/** Why `orca agent launch` from a bot's chat or its agent may not start this agent; null if it may. */
function forkAgentLaunchRefusal(
  context: Pick<RpcContext, 'caller' | 'orchestrationCaller'>,
  start: ForkAgentLaunch
): string | null {
  if (start.agent === 'claude' && start.mode === 'structured') {
    return null
  }
  if (!forkStarterRestricted(forkCallerOf(context), context.orchestrationCaller)) {
    return null
  }
  const what = start.mode === 'terminal' ? 'A terminal agent' : start.agent
  return `${FORK_AGENT_NOT_FENCEABLE}: ${REASON}. ${what} cannot be fenced; launch it with --agent claude --surface chat.`
}

/** Before the launch has any effect, so the refusal is its definitive answer and a retry says the same. */
export function assertForkAgentLaunchFenceable(
  context: Pick<RpcContext, 'caller' | 'orchestrationCaller'>,
  start: ForkAgentLaunch
): void {
  const refusal = forkAgentLaunchRefusal(context, start)
  if (refusal) {
    throw new AgentLaunchSurfaceUnavailableError(refusal, FORK_AGENT_NOT_FENCEABLE)
  }
}

/** Where the launch creates its chat or terminal, so a chat that falls back to a terminal is judged
 *  again. A workspace the launch created may exist by then, so this refusal is not typed as effect-free. */
export function assertForkAgentSurfaceFenceable(
  context: Pick<RpcContext, 'caller' | 'orchestrationCaller'>,
  start: ForkAgentLaunch
): void {
  const refusal = forkAgentLaunchRefusal(context, start)
  if (refusal) {
    throw new Error(refusal)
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
  return withForkCodexPlugins(sessionId, withAssistantCodexAppsOff(sessionId, threadConfig))
}

/** The chat a model switch moves (plan 5.7): a bot's own, or an agent's its chat started. */
export type ForkSwitchedChatOwner = { botId: string; agent: boolean }

/** Whether a switch of this chat must stay on Claude Code: a bot's own chat while the bot shares its
 *  memory with fewer than all bots, an agent's chat while its bot is restricted (decision 27). */
export function forkSwitchKeepsClaude(
  store: ForkStore,
  owner: ForkSwitchedChatOwner | null
): boolean {
  if (!owner) {
    return false
  }
  return owner.agent
    ? forkBotSharingRestricted(store, owner.botId)
    : readBotMemorySharing(store, owner.botId).mode !== 'all'
}

const SWITCH_REASON =
  "this bot's memory sharing is restricted, so its chats and agents continue only on Claude Code, which Orca can keep out of other bots' memory"

/** A bot's own chat put on another agent by a new chat or a changed default: the switch's rule. */
export function assertForkBotAgentFenceable(botId: string, agent: string | undefined): void {
  if (agent !== undefined) {
    assertForkSwitchFenceable(getActiveForkStore(), { botId, agent: false }, agent)
  }
}

/** Every launch of a bot's chat or its agent's, however it was started (a new chat, the bot's Chat,
 *  an automation's own agent): a restricted one runs only on Claude Code. The assistant's outside
 *  chats have no tools and no memory, so they are not judged. */
export function assertForkBotChatLaunchFenceable(
  owner: ForkSwitchedChatOwner | null,
  provider: string,
  toolFree: boolean
): void {
  if (owner && !toolFree) {
    assertForkSwitchFenceable(getActiveForkStore(), owner, provider)
  }
}

/** Refuses a switch that would drop the memory fence; any other switch goes ahead. */
export function assertForkSwitchFenceable(
  store: ForkStore,
  owner: ForkSwitchedChatOwner | null,
  agent: string
): void {
  if (agent !== 'claude' && forkSwitchKeepsClaude(store, owner)) {
    throw new Error(`${FORK_AGENT_NOT_FENCEABLE}: ${SWITCH_REASON}; ${agent} cannot be fenced.`)
  }
}
