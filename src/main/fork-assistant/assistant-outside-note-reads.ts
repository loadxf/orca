// Plan 5.3: what outside chats wrote is kept in the assistant's memory/notes/outside.md. A read of it,
// however the path is spelled, or a content search over a folder that holds it, is reading their words.
import { botHomeFolder } from '../bots/bot-home'
import type { Bot } from '../../shared/bot-types'
import { selectorValue } from './assistant-read-guard'
import { taintChat } from './assistant-always-allow'
import { assistantBotId } from './assistant-mark'
import { fromAssistant } from './assistant-not-coding'
import { forkCallerOf } from '../fork-bots/fork-caller'
import type { RpcContext, RpcRequest } from '../runtime/rpc/core'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { willyDelegation } from './willy-delegation'
import { hasWillyTaskInput, retireWillyOwnerInput } from './assistant-owner-input'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { willyOrdinaryOperation } from './willy-ordinary-catalog'

const EXTERNAL_DATA =
  /^(?:google|github|gitlab|linear|jira|bitbucket|browser|connector|webhooks|artifacts)\./
const HOSTED_PROVIDER_DATA = new Set([
  'bots.connect.wait',
  'bots.connect.redeem',
  'bots.slack.state',
  'bots.composio.apps',
  'bots.composio.app',
  'bots.composio.connections',
  'bots.composio.setup'
])

export function noteAssistantOutsideRead(request: RpcRequest, context: RpcContext): void {
  if (
    EXTERNAL_DATA.test(request.method) ||
    willyOrdinaryOperation(request.method) === 'external' ||
    HOSTED_PROVIDER_DATA.has(request.method) ||
    request.method === 'orchestration.check'
  ) {
    const caller = forkCallerOf(context)
    if (
      caller.kind === 'bot' &&
      (caller.botId === WILLY_BOT_ID ||
        willyDelegation()?.forSession(caller.sessionId) ||
        hasWillyTaskInput(caller))
    ) {
      const store = getStructuredAgentSessionHost()?.deps.store
      if (store) {
        retireWillyOwnerInput(store, caller.sessionId, true)
      }
      taintChat(caller.sessionId)
    }
  }
  const items =
    request.method.startsWith('bots.items.') &&
    request.method !== 'bots.items.owner.status' &&
    request.method !== 'bots.items.owner.snooze'
  if (!items && request.method !== 'files.search' && !request.method.startsWith('files.read')) {
    return
  }
  const assistant = assistantBotId()
  if (!assistant || !fromAssistant(request, context, assistant)) {
    return
  }
  const caller = forkCallerOf(context)
  const chat =
    caller.kind === 'bot'
      ? caller.sessionId
      : (named(request.params, 'callerSessionId') ??
        request.orchestrationCompatibilityEvidence?.agentSessionId)
  if (
    chat &&
    (items ||
      readsOutsideNotes(
        request.method,
        request.params,
        context.runtime.bots.list().find((bot) => bot.id === assistant) ?? null
      ))
  ) {
    taintChat(chat)
  }
}

const OUTSIDE_NOTES = /(^|\/)notes\/outside(\.md)?(\/|$)/

/** Lowercased, forward slashes, `.` dropped and `..` applied: case-insensitive disks name it many ways. */
function plainPath(path: string): string {
  const parts: string[] = []
  for (const part of path.replace(/\\/g, '/').toLowerCase().split('/')) {
    if (part === '..') {
      parts.pop()
    } else if (part !== '.' && part !== '') {
      parts.push(part)
    }
  }
  return parts.join('/')
}

function named(params: unknown, key: string): string | undefined {
  const value =
    typeof params === 'object' && params !== null
      ? Object.getOwnPropertyDescriptor(params, key)?.value
      : undefined
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** Where the call's workspace is: the assistant's home when it names it by id, or the path it names. */
function rootOf(params: unknown, assistant: Pick<Bot, 'folder' | 'folderWorkspaceId'> | null) {
  const selector = named(params, 'worktree')
  if (!selector) {
    return ''
  }
  const value = selectorValue(selector)
  if (assistant && value.includes(assistant.folderWorkspaceId)) {
    return botHomeFolder(assistant)
  }
  return /[\\/]/.test(value) ? value : ''
}

export function readsOutsideNotes(
  method: string,
  params: unknown,
  assistant: Pick<Bot, 'folder' | 'folderWorkspaceId'> | null
): boolean {
  const root = rootOf(params, assistant)
  if (method === 'files.search') {
    if (!assistant || !root) {
      return false
    }
    const notes = plainPath(`${botHomeFolder(assistant)}/memory/notes/outside.md`)
    const searched = plainPath(root)
    return notes === searched || notes.startsWith(`${searched}/`)
  }
  if (!method.startsWith('files.read')) {
    return false
  }
  const path =
    named(params, 'absolutePath') ?? named(params, 'relativePath') ?? named(params, 'path')
  if (!path) {
    return false
  }
  const absolute = named(params, 'absolutePath') !== undefined || /^([a-z]:)?[\\/]/i.test(path)
  return OUTSIDE_NOTES.test(plainPath(absolute ? path : `${root}/${path}`))
}
