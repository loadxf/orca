// Plugin switches per bot (plan 5.5, decision 24), kept in the fork store, owner-only (decision 28).
// Claude Code: a switch per plugin, passed as the session's own `enabledPlugins` setting at launch,
// which outranks the account-wide choice both ways and also stops a switched-off plugin's hooks and
// MCP servers (plan 18 trial 1, Claude Code 2.1.332). Codex 0.172 acts only on all plugins on or off
// for a chat (a per-thread `features.plugins`), so a Codex-powered bot gets one switch.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ForkClaudePlugin } from '../../shared/fork-bots/fork-bots-settings-types'
import { defaultClaudeConfigDir } from '../claude/structured/launch/claude-config-dir-pin'
import type { ForkStore } from '../fork-store/fork-store'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import type { ForkBotsHost } from './fork-project-bots'
import { BOT_NOT_FOUND } from './fork-project-hierarchy'
import { assertForkOwner } from './fork-owner-only'
import { forkBotOfSession } from './fork-session-bot'

const BOT_CLAUDE_PLUGINS_KIND = 'bot-claude-plugins'
const BOT_CODEX_PLUGINS_OFF_KIND = 'bot-codex-plugins-off'

function booleans(value: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  if (typeof value === 'object' && value !== null) {
    for (const [key, on] of Object.entries(value)) {
      if (typeof on === 'boolean') {
        out[key] = on
      }
    }
  }
  return out
}

/** The bot's own choice per Claude plugin id (`name@marketplace`); a plugin absent follows the account. */
export function readBotClaudePlugins(store: ForkStore, botId: string): Record<string, boolean> {
  const value = store.read(BOT_CLAUDE_PLUGINS_KIND, botId)
  return booleans(
    typeof value === 'object' && value !== null && 'plugins' in value ? value.plugins : null
  )
}

export function readAllBotClaudePlugins(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>
): Record<string, Record<string, boolean>> {
  const live = new Set(host.getBots().map((bot) => bot.id))
  const all: Record<string, Record<string, boolean>> = {}
  for (const record of store.list(BOT_CLAUDE_PLUGINS_KIND)) {
    const plugins = readBotClaudePlugins(store, record.key)
    if (Object.keys(plugins).length > 0 && live.has(record.key)) {
      all[record.key] = plugins
    }
  }
  return all
}

function assertBot(host: Pick<ForkBotsHost, 'getBots'>, botId: string): void {
  if (!host.getBots().some((bot) => bot.id === botId)) {
    throw new Error(`${BOT_NOT_FOUND}: there is no such bot on this computer.`)
  }
}

/** `on` null puts the plugin back on the account-wide choice. */
export function setBotClaudePlugin(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>,
  caller: ForkCaller,
  args: { botId: string; plugin: string; on: boolean | null }
): void {
  assertForkOwner(caller, "a bot's plugins")
  assertBot(host, args.botId)
  const plugins = readBotClaudePlugins(store, args.botId)
  delete plugins[args.plugin]
  if (args.on !== null) {
    plugins[args.plugin] = args.on
  }
  if (Object.keys(plugins).length === 0) {
    store.delete(BOT_CLAUDE_PLUGINS_KIND, args.botId)
  } else {
    store.write(BOT_CLAUDE_PLUGINS_KIND, args.botId, { plugins })
  }
  notifyForkBotsChanged()
}

async function readJsonObject(path: string): Promise<Record<string, unknown>> {
  let text: string
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    // slop-ok: a missing file is no plugins installed or none set; other failures are logged.
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      console.warn('[fork-bots] a Claude Code plugin file could not be read', path, error)
    }
    return {}
  }
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? Object.fromEntries(Object.entries(parsed))
      : {}
  } catch (error) {
    console.warn('[fork-bots] a Claude Code plugin file could not be read', path, error)
    return {}
  }
}

/** The plugins installed in this computer's Claude Code config, with each one's account-wide choice. */
export async function listClaudePlugins(
  configDir = defaultClaudeConfigDir()
): Promise<ForkClaudePlugin[]> {
  const [installed, settings] = await Promise.all([
    readJsonObject(join(configDir, 'plugins', 'installed_plugins.json')),
    readJsonObject(join(configDir, 'settings.json'))
  ])
  const enabled = booleans(settings.enabledPlugins)
  const ids =
    typeof installed.plugins === 'object' && installed.plugins !== null
      ? Object.keys(installed.plugins)
      : []
  return ids
    .map((id) => {
      const at = id.lastIndexOf('@')
      return {
        id,
        name: at > 0 ? id.slice(0, at) : id,
        marketplace: at > 0 ? id.slice(at + 1) : '',
        enabled: enabled[id] === true
      }
    })
    .sort((a, b) => a.id.localeCompare(b.id))
}

type ClaudeSettingsOverlay = { settings?: string | Record<string, unknown> }

/** Short deterministic key of a Claude launch's `enabledPlugins` overlay, stored in a relayed launch's keep note. */
export function forkClaudePluginsKey(options: ClaudeSettingsOverlay | undefined): string {
  const overlay =
    typeof options?.settings === 'object' && options.settings !== null ? options.settings : null
  const entries = Object.entries(booleans(overlay?.enabledPlugins)).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  )
  if (entries.length === 0) {
    return 'none'
  }
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex').slice(0, 16)
}

/** A Claude launch's options with its bot's plugin choices laid over the session's settings: a bot's
 *  chat, or an agent its chat started. */
export function withForkClaudePlugins<O extends ClaudeSettingsOverlay>(
  sessionId: string,
  options: O
): O {
  let choices: Record<string, boolean>
  try {
    const bot = forkBotOfSession(sessionId)
    // The bot's own chats and the Claude agents it starts (plan 5.4).
    choices = bot ? readBotClaudePlugins(getActiveForkStore(), bot.botId) : {}
  } catch (error) {
    console.warn("[fork-bots] could not read a bot's plugin switches at launch", error)
    return options
  }
  if (Object.keys(choices).length === 0) {
    return options
  }
  const overlay = typeof options.settings === 'object' ? options.settings : {}
  const enabledPlugins = { ...booleans(overlay.enabledPlugins), ...choices }
  return { ...options, settings: { ...overlay, enabledPlugins } }
}

/** Whether the owner switched every Codex plugin off for the bot's chats. */
export function readBotCodexPluginsOff(store: ForkStore, botId: string): boolean {
  return store.read(BOT_CODEX_PLUGINS_OFF_KIND, botId) !== undefined
}

export function readAllBotCodexPluginsOff(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>
): string[] {
  const live = new Set(host.getBots().map((bot) => bot.id))
  return store
    .list(BOT_CODEX_PLUGINS_OFF_KIND)
    .map((record) => record.key)
    .filter((botId) => live.has(botId))
}

export function setBotCodexPlugins(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>,
  caller: ForkCaller,
  args: { botId: string; on: boolean }
): void {
  assertForkOwner(caller, "a bot's plugins")
  assertBot(host, args.botId)
  if (args.on) {
    store.delete(BOT_CODEX_PLUGINS_OFF_KIND, args.botId)
  } else {
    store.write(BOT_CODEX_PLUGINS_OFF_KIND, args.botId, { off: true })
  }
  notifyForkBotsChanged()
}

/** A Codex launch's thread config, with every plugin off when its bot's switch is off: a bot's chat,
 *  or an agent its chat started. */
export function withForkCodexPlugins(
  sessionId: string,
  threadConfig: Record<string, unknown> | null
): { threadConfig?: Record<string, unknown> } {
  let off = false
  try {
    const bot = forkBotOfSession(sessionId)
    // The bot's own chats and the Codex agents it starts (plan 5.4).
    off = bot !== null && readBotCodexPluginsOff(getActiveForkStore(), bot.botId)
  } catch (error) {
    console.warn("[fork-bots] could not read a bot's Codex plugin switch at launch", error)
  }
  if (off) {
    return { threadConfig: { ...threadConfig, 'features.plugins': false } }
  }
  return threadConfig ? { threadConfig } : {}
}
