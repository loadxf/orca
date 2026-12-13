// Decision 35: no bot reads the assistant's memory or chats. Every Orca command that reads a bot's
// memory or chats is listed in assistant-read-catalog.ts with where its target is named, and
// refused here when that target is the assistant and the caller is neither the owner nor the
// assistant. The test beside this file fails when a command in these namespaces is unclassified.
import { isAbsolute } from 'node:path'
import { parseOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import {
  isPathInsideOrEqual,
  isWindowsAbsolutePathLike
} from '../../shared/file-access/cross-platform-path'
import { botHomeFolder } from '../bots/bot-home'
import {
  browseTargetInsideHome,
  localPathInsideHomeLexical,
  stripWindowsExtendedPrefix
} from '../fork-bots/bot-home-path-containment'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { FORK_MEMORY_NOT_SHARED } from '../fork-bots/fork-memory-sharing'
import { forkBotOfSession, forkSessionBotsInstalled } from '../fork-bots/fork-session-bot'
import { isOwnerRpcCaller } from '../fork-pairing/owner-caller'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { RpcContext } from '../runtime/rpc/core'
import { assistantBotId } from './assistant-mark'
import {
  BOT_DATA_READS,
  NO_BOT_DATA_READS,
  READ_REVIEWED_NAMESPACES,
  type BotDataRead
} from './assistant-read-catalog'

export { BOT_DATA_READS, NO_BOT_DATA_READS, READ_REVIEWED_NAMESPACES, type BotDataRead }

const CHAT_PLACED_KINDS: ReadonlySet<string> = new Set([
  'chat',
  'session-address',
  'dispatch',
  'task'
])

function at(value: unknown, path: readonly string[]): unknown {
  let current = value
  for (const key of path) {
    current =
      typeof current === 'object' && current !== null
        ? Object.getOwnPropertyDescriptor(current, key)?.value
        : undefined
  }
  return current
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** The path or id a workspace selector names: past its `id:` or `path:` prefix, and whole when it
 *  is a raw Windows path, whose drive letter is not a prefix. */
export function selectorValue(selector: string): string {
  return isWindowsAbsolutePathLike(selector) ? selector : selector.slice(selector.indexOf(':') + 1)
}

/** A workspace selector names the bot's home by its folder workspace id or by a path inside it. */
export function namesHome(
  selector: string,
  home: { folderWorkspaceId: string; folder: string }
): boolean {
  const value = stripWindowsExtendedPrefix(selectorValue(selector))
  return value.includes(home.folderWorkspaceId) || isPathInsideOrEqual(home.folder, value)
}

function readsAssistant(
  read: Extract<BotDataRead, { field: readonly string[] }>,
  params: unknown,
  runtime: Pick<OrcaRuntimeService, 'bots' | 'getOrchestrationDb' | 'terminalWorktreeId'>,
  assistantId: string
): boolean {
  const target = text(at(params, read.field))
  if (!target && !read.pathFields && !read.terminalField) {
    return false
  }
  switch (read.kind) {
    case 'bot':
      return target === assistantId
    case 'chat':
      return target !== undefined && forkBotOfSession(target)?.botId === assistantId
    case 'session-address': {
      const session = target ? parseOrcaSessionAddress(target) : null
      return session !== null && forkBotOfSession(session)?.botId === assistantId
    }
    case 'task':
    case 'dispatch': {
      if (!target) {
        return false
      }
      const db = runtime.getOrchestrationDb()
      const row =
        read.kind === 'task' ? db.getDispatchContext(target) : db.getDispatchContextById(target)
      const creator = text(at(row, ['creator_orca_session_id']))
      return creator !== undefined && forkBotOfSession(creator)?.botId === assistantId
    }
    case 'server-path': {
      const assistant = runtime.bots.list().find((entry) => entry.id === assistantId)
      return (
        assistant !== undefined &&
        target !== undefined &&
        browseTargetInsideHome(target, botHomeFolder(assistant))
      )
    }
    case 'workspace':
    case 'terminal': {
      const assistant = runtime.bots.list().find((entry) => entry.id === assistantId)
      if (!assistant) {
        return false
      }
      const folder = botHomeFolder(assistant)
      const home = { folderWorkspaceId: assistant.folderWorkspaceId, folder }
      const selector =
        target === undefined
          ? null
          : read.kind === 'terminal'
            ? runtime.terminalWorktreeId(target)
            : target
      if (selector !== null && namesHome(selector, home)) {
        return true
      }
      const termId = read.terminalField ? text(at(params, [read.terminalField])) : undefined
      const termWorktree = termId ? runtime.terminalWorktreeId(termId) : null
      if (termWorktree !== null && namesHome(termWorktree, home)) {
        return true
      }
      if (!read.pathFields) {
        return false
      }
      const rawBase = target ? stripWindowsExtendedPrefix(selectorValue(target)) : undefined
      const basePath =
        rawBase && (isAbsolute(rawBase) || isWindowsAbsolutePathLike(rawBase)) ? rawBase : undefined
      return read.pathFields.some((pathField) => {
        const candidate = text(at(params, [pathField]))
        return candidate !== undefined && localPathInsideHomeLexical(candidate, folder, basePath)
      })
    }
  }
}

export function assertMayReadAssistant(
  request: { method: string; params?: unknown },
  context: Pick<RpcContext, 'caller'> & {
    runtime: Pick<
      OrcaRuntimeService,
      'bots' | 'getOrchestrationDb' | 'terminalWorktreeId' | 'ensureStructuredAgentSessionHost'
    >
  },
  assistant: () => string | null = assistantBotId,
  chatsPlaced: () => boolean = forkSessionBotsInstalled
): void {
  const read = BOT_DATA_READS[request.method]
  const assistantId = read && read.kind !== 'in-handler' ? assistant() : null
  if (!read || read.kind === 'in-handler' || !assistantId || isOwnerRpcCaller(context.caller)) {
    return
  }
  if (read.kind === 'app-only') {
    throw new Error(`${FORK_MEMORY_NOT_SHARED}: ${request.method} is read only in the Orca app.`)
  }
  const caller = forkCallerOf(context)
  if (caller.kind === 'bot' && caller.botId === assistantId) {
    return
  }
  if (!('field' in read)) {
    return
  }
  // Before the chat host is up a chat's bot can't be told: start it, and have the caller ask again.
  if (CHAT_PLACED_KINDS.has(read.kind) && !chatsPlaced()) {
    void context.runtime.ensureStructuredAgentSessionHost().catch(() => undefined)
    throw new Error(`${FORK_MEMORY_NOT_SHARED}: chats are still loading; try again in a moment.`)
  }
  if (readsAssistant(read, request.params, context.runtime, assistantId)) {
    throw new Error(`${FORK_MEMORY_NOT_SHARED}: no bot reads the assistant's memory or chats.`)
  }
}
