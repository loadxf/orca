// Plan 4.4 and P11 (A22): the assistant's chats with tools get only the tool servers Orca hands
// them, so its ask-first rules see every connector call. A provider's own connectors (claude.ai's,
// Codex apps and plugins, servers in the owner's own config) are switched off for it.
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { recordedAssistantChatKind } from './assistant-chat-kind'
import { assistantBotId } from './assistant-mark'

/** Whether this chat or worker belongs to the assistant and carries tools (not an outside chat). */
export function isAssistantSessionWithTools(
  sessionId: string,
  assistant: string | null = assistantBotId(),
  botOfChat: (sessionId: string) => { botId: string; agent: boolean } | null = forkBotOfSession,
  kindOf: (sessionId: string) => 'yours' | 'outside' | null = recordedAssistantChatKind
): boolean {
  if (!assistant) {
    return false
  }
  const owner = botOfChat(sessionId)
  return owner?.botId === assistant && (owner.agent || kindOf(sessionId) !== 'outside')
}

/** A permission rule naming an MCP server denies every tool it has. */
export const CLAUDE_CHROME_TOOLS = 'mcp__claude-in-chrome'

/** Claude: only the servers Orca passes at launch, none from any other config; and not Claude Code's
 *  own Chrome tools, which drive the owner's signed-in browser and come from no MCP config. */
export function withAssistantClaudeServersOnly<
  T extends { strictMcpConfig?: boolean; disallowedTools?: string[] }
>(
  sessionId: string,
  options: T,
  withTools: (sessionId: string) => boolean = isAssistantSessionWithTools
): T {
  if (!withTools(sessionId)) {
    return options
  }
  return {
    ...options,
    strictMcpConfig: true,
    disallowedTools: [...(options.disallowedTools ?? []), CLAUDE_CHROME_TOOLS]
  }
}

const SERVER_TABLE = /^\s*\[mcp_servers\.([A-Za-z0-9_-]+)\]\s*$/gm

let configServers: string[] = []

/** Re-reads the MCP servers the owner's own Codex config lists (`[mcp_servers.<name>]`); read at
 *  startup and again at each launch of the assistant on Codex, for the next one. */
export async function readCodexConfigServers(
  read: () => Promise<string> = () =>
    readFile(join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml'), 'utf8')
): Promise<string[]> {
  const text = await read().catch(() => '')
  configServers = [...text.matchAll(SERVER_TABLE)].map((match) => match[1]!)
  return configServers
}

/** Codex: apps (ChatGPT connectors), plugins and the owner's own configured MCP servers off for the
 *  thread; the servers Orca hands the bot are added after, under their own names. */
export function withAssistantCodexAppsOff(
  sessionId: string,
  threadConfig: Record<string, unknown> | null,
  withTools: (sessionId: string) => boolean = isAssistantSessionWithTools,
  ownServers: () => string[] = () => configServers
): Record<string, unknown> | null {
  if (!withTools(sessionId)) {
    return threadConfig
  }
  void readCodexConfigServers()
  const serversOff = Object.fromEntries(
    ownServers().map((name) => [`mcp_servers.${name}.enabled`, false])
  )
  return { ...serversOff, ...threadConfig, 'features.apps': false, 'features.plugins': false }
}
