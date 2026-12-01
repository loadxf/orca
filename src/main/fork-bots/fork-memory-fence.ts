// The file fence (plan 9.3 part 2): a Claude Code session working for a bot, the bot's own chat or an
// agent it started, launches with Claude Code's `permissions.deny` rules refusing its file tools the
// homes of the bots it may not read (fork-memory-sharing.ts) and those bots' chat logs. The rules hold in
// every permission mode, full access included (plan 18 trial 2). They do not reach shell commands: on
// Windows Claude Code has no sandbox, so a script run through the shell still reads (plan 9.3).
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import { botHomeFolder } from '../bots/bot-home'
import {
  claudeProjectsRootDirs,
  codexHomeSessionsDir
} from '../ai-vault/discovery/session-scanner-roots'
import { getActiveForkStoreFor, type ForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { forkMayReadBot } from './fork-memory-sharing'
import type { ForkBotsHost } from './fork-project-bots'
import type { ForkBriefingStore } from './fork-project-turn-context'
import { forkBotOfSession, type ForkSessionBot } from './fork-session-bot'

type FenceBot = Pick<Bot, 'id' | 'folder'>

export type ForkFenceInput = {
  store: ForkStore
  host: ForkBotsHost
  bots: readonly FenceBot[]
  /** The session's bot, and whether the session is an agent the bot started. */
  reader: ForkSessionBot
  homeOf?: (bot: FenceBot) => string
  claudeProjectsDirs: readonly string[]
  codexSessionsDirs: readonly string[]
}

/** A path as Claude Code's permission rules spell an absolute one: `//c/Users/…` on Windows. */
export function claudeRulePath(path: string): string {
  const forward = path.replace(/\\/g, '/').replace(/\/+$/, '')
  const drive = /^([A-Za-z]):\//.exec(forward)
  return drive ? `//${drive[1].toLowerCase()}/${forward.slice(3)}` : `/${forward}`
}

/** Claude Code keeps a folder's chat logs under `projects/` named for the folder, with every
 *  character that is not a letter or digit as `-`. */
export function claudeLogFolderName(folder: string): string {
  return folder.replace(/[^A-Za-z0-9]/g, '-')
}

function folderRules(folder: string): string[] {
  const path = claudeRulePath(folder)
  return [`Read(${path}/**)`, `Edit(${path}/**)`]
}

/** An agent kept out of its own bot's memory still works in the bot's folder: only the memory goes. */
function memoryRules(home: string): string[] {
  const memory = claudeRulePath(join(home, 'MEMORY.md'))
  return [`Read(${memory})`, `Edit(${memory})`, ...folderRules(join(home, 'memory'))]
}

/** The deny rules for one Claude session working for `reader`'s bot; empty when it may read every
 *  bot's memory. */
export function forkFenceRules(input: ForkFenceInput): string[] {
  const homeOf = input.homeOf ?? ((bot: FenceBot) => botHomeFolder(bot))
  const caller: ForkCaller = {
    kind: 'bot',
    botId: input.reader.botId,
    sessionId: '',
    agent: input.reader.agent
  }
  const fenced = input.bots.filter(
    (bot) => !forkMayReadBot(input.store, input.host, caller, bot.id)
  )
  if (fenced.length === 0) {
    return []
  }
  const own = input.bots.find((bot) => bot.id === input.reader.botId)
  const ownLogs = own ? claudeLogFolderName(homeOf(own)) : null
  const rules: string[] = []
  for (const bot of fenced) {
    const home = homeOf(bot)
    // Only an agent whose bot does not share with its agents is fenced from its own bot.
    const isOwn = bot.id === input.reader.botId
    rules.push(...(isOwn ? memoryRules(home) : folderRules(home)))
    const logs = claudeLogFolderName(home)
    for (const projects of input.claudeProjectsDirs) {
      rules.push(...folderRules(join(projects, logs)))
      // Chats run in a folder inside the home log beside it; not when that would catch the reader's own.
      if (isOwn || !ownLogs?.startsWith(`${logs}-`)) {
        rules.push(...folderRules(join(projects, `${logs}-*`)))
      }
    }
  }
  // Codex keeps every chat's log in one folder, so a fenced session is refused all of it.
  for (const sessions of input.codexSessionsDirs) {
    rules.push(...folderRules(sessions))
  }
  return [...new Set(rules)]
}

let active: { orcaStore: () => ForkBriefingStore; bots: () => readonly FenceBot[] } | null = null

/** Installed with the bots wiring, beside the lookup of a session's bot. */
export function installForkFenceHost(host: NonNullable<typeof active>): void {
  active = host
}

export const FORK_FENCE_UNKNOWN = 'fork_fence_unknown'

/** The deny rules for a session's launch; empty for a session no bot owns, or one that may read all.
 *  Throws when it cannot tell whether a bot owns the session: a launch then stops rather than start
 *  a bot's session unfenced. */
export function forkFenceRulesForSession(sessionId: string): string[] {
  let reader: ForkSessionBot | null
  try {
    reader = forkBotOfSession(sessionId)
  } catch (error) {
    throw new Error(
      `${FORK_FENCE_UNKNOWN}: Orca could not tell whether this chat works for a bot, so it does not start it unfenced. Try again; if it keeps failing, restart Orca.`,
      { cause: error }
    )
  }
  if (!reader) {
    return []
  }
  if (!active) {
    throw new Error(`${FORK_FENCE_UNKNOWN}: the bots' file fence is not set up yet. Try again.`)
  }
  const orca = active.orcaStore()
  const host: ForkBotsHost = {
    getProjects: () => orca.getProjects?.() ?? [],
    getProjectHostSetups: () => orca.getProjectHostSetups?.() ?? [],
    getBots: () => orca.getBots?.() ?? []
  }
  const codexSessions = codexHomeSessionsDir()
  return forkFenceRules({
    store: getActiveForkStoreFor(host.getProjects()),
    host,
    bots: active.bots(),
    reader,
    claudeProjectsDirs: claudeProjectsRootDirs({}),
    codexSessionsDirs: [codexSessions, join(codexSessions, '..', 'archived_sessions')]
  })
}

type ClaudeSettingsOverlay = { settings?: string | Record<string, unknown> }

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

/** A Claude launch's options with the fence added to the session's own settings. A fence that cannot
 *  be worked out stops the launch rather than start a bot's session unfenced. */
export function withForkClaudeFence<O extends ClaudeSettingsOverlay>(
  sessionId: string,
  options: O
): O {
  const deny = forkFenceRulesForSession(sessionId)
  if (deny.length === 0) {
    return options
  }
  const overlay = typeof options.settings === 'object' ? options.settings : {}
  const permissions =
    typeof overlay.permissions === 'object' && overlay.permissions !== null
      ? overlay.permissions
      : {}
  const earlier = 'deny' in permissions ? strings(permissions.deny) : []
  return {
    ...options,
    settings: { ...overlay, permissions: { ...permissions, deny: [...earlier, ...deny] } }
  }
}
