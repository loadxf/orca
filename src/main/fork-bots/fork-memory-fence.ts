// The file fence (plan 9.3 part 2): a Claude Code session working for a bot, the bot's own chat or an
// agent it started, launches with Claude Code's `permissions.deny` rules refusing its file tools every
// other bot's home and chat logs, whatever the sharing settings, and the fork's settings file, which
// only the owner changes. Memory another bot shares is read
// through Orca (`orca bot memory read`), which leaves out what was written for someone else (plan 9.4),
// and a bot writes only its own memory. The rules hold in every permission mode, full access
// included (plan 18 trial 2). They do not reach shell commands: Orca turns on no Claude Code sandbox, so
// a script run through the shell still reads (plan 9.3).
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { botHomeFolder } from '../bots/bot-home'
import {
  claudeProjectsRootDirs,
  codexHomeSessionsDir
} from '../ai-vault/discovery/session-scanner-roots'
import { getActiveForkStoreFor, type ForkStore } from '../fork-store/fork-store'
import { readBotMemoryAgentsOn } from './fork-memory-sharing'
import type { ForkBriefingStore } from './fork-project-turn-context'
import { forkBotOfSession, type ForkSessionBot } from './fork-session-bot'
import { resolveOrcaManagedCodexHomePath } from '../codex/configuration/homes/codex-home-paths'
import { hostAdditionalCodexHomePaths } from '../native-chat/transcript-discovery/host-readable-transcript-path'

type FenceBot = Pick<Bot, 'id' | 'folder'>

export type ForkFenceInput = {
  store: ForkStore
  bots: readonly FenceBot[]
  /** The session's bot, and whether the session is an agent the bot started. */
  reader: ForkSessionBot
  homeOf?: (bot: FenceBot) => string
  claudeProjectsDirs: readonly string[]
  codexSessionsDirs: readonly string[]
  /** Orca's settings files a bot never touches: the fork's own settings (orca-fork.json). */
  settingsFiles: readonly string[]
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

/** The deny rules for one Claude session working for `reader`'s bot. */
export function forkFenceRules(input: ForkFenceInput): string[] {
  const homeOf = input.homeOf ?? ((bot: FenceBot) => botHomeFolder(bot))
  const own = input.bots.find((bot) => bot.id === input.reader.botId)
  const ownLogs = own ? claudeLogFolderName(homeOf(own)) : null
  // Only an agent whose bot does not share with its agents is fenced from its own bot.
  const ownMemoryOut = input.reader.agent && !readBotMemoryAgentsOn(input.store, input.reader.botId)
  const rules = input.settingsFiles.flatMap((file) => {
    const path = claudeRulePath(file)
    return [`Read(${path})`, `Edit(${path})`]
  })
  for (const bot of input.bots) {
    const home = homeOf(bot)
    const isOwn = bot.id === input.reader.botId
    if (isOwn && !ownMemoryOut) {
      continue
    }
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
  // Codex keeps every chat's log in one folder, other bots' among them, so all of it is refused.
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

/** Every Codex home's chat logs: the user's, Orca's managed one and each account's. */
function codexChatLogDirs(): string[] {
  const homes = [
    join(codexHomeSessionsDir(), '..'),
    resolveOrcaManagedCodexHomePath(),
    ...hostAdditionalCodexHomePaths()
  ]
  return homes.flatMap((home) => [join(home, 'sessions'), join(home, 'archived_sessions')])
}

/** The deny rules for a session's launch; empty for a session no bot owns.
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
  const store = getActiveForkStoreFor(active.orcaStore().getProjects?.() ?? [])
  return forkFenceRules({
    store,
    bots: active.bots(),
    reader,
    claudeProjectsDirs: claudeProjectsRootDirs({}),
    codexSessionsDirs: codexChatLogDirs(),
    settingsFiles: store.file ? [store.file] : []
  })
}

type ClaudeSettingsOverlay = { settings?: string | Record<string, unknown> }

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

/** A session's fence as its Claude runs it: the rules its launch already had, and the fence's. */
export type ForkLaunchedFence = {
  permissions: Record<string, unknown>
  earlier: string[]
  deny: string[]
}

const launchedFences = new BoundedMap<string, ForkLaunchedFence>({ maxEntries: 2_000 })

export function forkLaunchedFence(sessionId: string): ForkLaunchedFence | undefined {
  return launchedFences.get(sessionId)
}

export function noteForkLaunchedFence(sessionId: string, fence: ForkLaunchedFence): void {
  launchedFences.set(sessionId, fence)
}

/** A Claude launch's options with the fence added to the session's own settings. A fence that cannot
 *  be worked out stops the launch rather than start a bot's session unfenced. */
export function withForkClaudeFence<O extends ClaudeSettingsOverlay>(
  sessionId: string,
  options: O
): O {
  const deny = forkFenceRulesForSession(sessionId)
  if (deny.length === 0) {
    launchedFences.delete(sessionId)
    return options
  }
  const overlay = typeof options.settings === 'object' ? options.settings : {}
  const permissions =
    typeof overlay.permissions === 'object' && overlay.permissions !== null
      ? overlay.permissions
      : {}
  const earlier = 'deny' in permissions ? strings(permissions.deny) : []
  launchedFences.set(sessionId, { permissions: { ...permissions }, earlier, deny })
  return {
    ...options,
    settings: { ...overlay, permissions: { ...permissions, deny: [...earlier, ...deny] } }
  }
}
