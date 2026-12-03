import type { ExecutionHostId } from '../execution-host/execution-host'
import type { ForkReportsToOverride } from './fork-hierarchy'
import type { ForkMemorySharing } from './fork-memory-sharing-types'

/** The most bots one project holds: the limit of its room. */
export const MAX_PROJECT_BOTS = 32

export const MAX_PROJECT_INSTRUCTIONS_LENGTH = 8000

export const MAX_BOT_AGENT_RULES_LENGTH = 8000

/** The fork's bots settings that only the owner changes, as the app reads them. */
export type ForkBotsSettings = {
  /** The computer bots' projects use unless a project names its own. First version: this one. */
  defaultComputer: ExecutionHostId
  /** Each project's settings, by project id; a project with none set is absent. */
  projects: Record<string, ForkProjectBotsSettings>
  /** Each bot's default "reports to" (plan 8.1), by bot id; a bot with none is absent. */
  botReportsTo: Record<string, string>
  /** Each bot's agent rules (plan 5.3), by bot id; a bot with none is absent. */
  botAgentRules: Record<string, string>
  /** Each bot's linked-project skills switched off (plan 5.3), by bot id; none off is absent. */
  botSkillsOff: Record<string, ForkSkillOff[]>
  /** Each Claude-powered bot's own choice per plugin id (plan 5.5); a plugin absent follows the account. */
  botClaudePlugins: Record<string, Record<string, boolean>>
  /** Codex-powered bots whose chats run with every Codex plugin off (plan 5.5). */
  botCodexPluginsOff: string[]
  /** Each bot's memory sharing (plan 9.1), by bot id; a bot sharing with all bots is absent. */
  botMemorySharing: Record<string, ForkMemorySharing>
  /** Bots that do not share memory with the agents they start (plan 9.1). */
  botMemoryAgentsOff: string[]
  /** The assistant's bot id (decision 33); null where there is none. */
  assistantBotId: string | null
  /** Canonical chat ids moved to Archive via Finish. */
  archivedChatIds?: string[]
  /** Filed bot chats mapped from chatId to projectId. */
  chatProjects?: Record<string, string>
}

/** One skill of a project a bot links for skills, by the project's repo and the skill's name. */
export type ForkSkillOff = { repoId: string; skill: string }

/** What the owner set on one project's Bots section (plan 6.2). */
export type ForkProjectBotsSettings = {
  /** The project's own computer; null means the default. */
  computer: ExecutionHostId | null
  /** This computer's bots assigned to the project. */
  botIds: string[]
  /** What every assigned bot is told when it works on the project; empty when none. */
  instructions: string
  /** One of the assigned bots, or null for none. */
  leaderBotId: string | null
  /** The project's own "reports to" for an assigned bot, over its default; absent: the default. */
  reportsTo: Record<string, ForkReportsToOverride>
}

/** A Claude Code plugin installed on this computer, with the account-wide choice. */
export type ForkClaudePlugin = {
  /** `name@marketplace`, as Claude Code's `enabledPlugins` names it. */
  id: string
  name: string
  marketplace: string
  enabled: boolean
}
