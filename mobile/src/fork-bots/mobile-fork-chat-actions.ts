import { botListParams } from '../../../src/shared/bot-avatar'
import type { Bot } from '../../../src/shared/bot-types'
import { BOT_AGENTS, type BotAgent } from '../../../src/shared/bots/bot-record-schemas'
import type { BotLaunch } from '../../../src/shared/bots/bot-launch'
import type {
  ForkFinishChatResult,
  ForkHandoffChatResult,
  ForkSwitchChatModelResult
} from '../../../src/shared/fork-bots/fork-chat-actions'
import { parseChatNlCommand } from '../../../src/shared/fork-bots/chat-nl-commands'
import { translate, type Translate } from '../i18n/mobile-i18n'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'

/** Where a switch or handoff left the conversation, for the phone to open it. */
export type MobileForkChatOpenTarget =
  | { kind: 'chat'; sessionId: string }
  | { kind: 'bot-chat'; sessionId: string; folderWorkspaceId: string }

const ACTION_TIMEOUT_MS = 120_000
const FINISH_TIMEOUT_MS = 190_000

const BOT_AGENT_SET: ReadonlySet<string> = new Set(BOT_AGENTS)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isBotAgent(value: unknown): value is BotAgent {
  return typeof value === 'string' && BOT_AGENT_SET.has(value)
}

function readResultObject(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error('Unexpected response from Orca host.')
  }
  return value
}

export async function sendMobileRpc(
  client: RpcClient,
  method: string,
  params: unknown,
  timeoutMs: number
): Promise<unknown> {
  const response = await client.sendRequest(method, params, { timeoutMs })
  if ('error' in response && response.error) {
    throw new Error(response.error.message || `RPC ${method} failed`)
  }
  return 'result' in response ? response.result : undefined
}

export function orderBotsWithAssistant<T extends { id: string }>(
  bots: readonly T[],
  assistantBotId: string | null
): T[] {
  if (!assistantBotId) {
    return [...bots]
  }
  return [
    ...bots.filter((entry) => entry.id === assistantBotId),
    ...bots.filter((entry) => entry.id !== assistantBotId)
  ]
}

export async function fetchMobileAssistantBotId(client: RpcClient): Promise<string | null> {
  try {
    const raw = await sendMobileRpc(client, 'bots.fork.settings', undefined, 10_000)
    if (!isRecord(raw) || typeof raw.assistantBotId !== 'string') {
      return null
    }
    return raw.assistantBotId
  } catch {
    return null
  }
}

export async function fetchMobileHostBots(client: RpcClient): Promise<Bot[]> {
  const raw = await sendMobileRpc(client, 'bots.list', botListParams(), 15_000)
  if (!isRecord(raw) || !Array.isArray(raw.bots)) {
    return []
  }
  return raw.bots.filter(
    (entry): entry is Bot =>
      isRecord(entry) && typeof entry.id === 'string' && typeof entry.name === 'string'
  )
}

/** The agents a chat can move to on this computer: as the desktop's Switch provider, only those it
 *  can run now, not ones it would install first. An older host that doesn't say keeps them all. */
export async function fetchMobileAgentChoices(client: RpcClient): Promise<BotAgent[]> {
  const raw = await sendMobileRpc(client, 'bots.agentChoices', undefined, 15_000)
  if (!isRecord(raw) || !Array.isArray(raw.agents)) {
    return []
  }
  const unavailable = isRecord(raw.unavailable) ? raw.unavailable : {}
  return raw.agents.filter(isBotAgent).filter((agent) => unavailable[agent] === undefined)
}

/** Some chats may only continue on Claude; the host refuses any other pick for them. Null when the
 *  computer couldn't be asked. */
export async function fetchMobileContinueOnlyClaude(
  client: RpcClient,
  sessionId: string
): Promise<boolean | null> {
  const limit = await sendMobileRpc(
    client,
    'bots.fork.continueWithModelLimit',
    { sessionId },
    10_000
  ).catch(() => null)
  return isRecord(limit) ? limit.onlyClaude === true : null
}

/** A host refusal as the person can act on it; a phone not marked as the owner's says how to mark it. */
export function mobileForkActionErrorText(error: unknown, fallback: string, t: Translate): string {
  const message = error instanceof Error ? error.message : ''
  // The assistant's chats are the owner's alone; only "still loading" is worth its own words.
  if (message.startsWith('fork_memory_not_shared') && !message.includes('still loading')) {
    return t(
      'fork.chatActions.assistantChatNotYours',
      'Your assistant’s chats open only in the Orca window or on a phone marked as yours. In Orca on the computer, open Settings → Mobile and mark this phone as yours.'
    )
  }
  if (message.startsWith('fork_owner_only')) {
    return t(
      'fork.chatActions.notYourPhone',
      'This computer doesn’t count this phone as yours yet. In Orca on the computer, open Settings → Mobile and mark this phone as yours.'
    )
  }
  const coded = /^[a-z]+(?:_[a-z]+)+: (.+)$/s.exec(message)?.[1]
  const text = coded ?? message
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : fallback
}

export async function runMobileSwitchChatModel(
  client: RpcClient,
  params: { sessionId: string; agent?: BotAgent; launch?: BotLaunch; query?: string }
): Promise<ForkSwitchChatModelResult> {
  const raw = await sendMobileRpc(client, 'bots.fork.switchChatModel', params, ACTION_TIMEOUT_MS)
  const obj = readResultObject(raw)
  if (
    obj.kind === 'in-place' &&
    typeof obj.sessionId === 'string' &&
    typeof obj.workspaceId === 'string' &&
    isBotAgent(obj.agent) &&
    typeof obj.label === 'string'
  ) {
    return {
      kind: 'in-place',
      sessionId: obj.sessionId,
      workspaceId: obj.workspaceId,
      agent: obj.agent,
      ...(typeof obj.model === 'string' ? { model: obj.model } : {}),
      label: obj.label
    }
  }
  if (
    obj.kind === 'switched' &&
    typeof obj.sessionId === 'string' &&
    typeof obj.previousSessionId === 'string' &&
    typeof obj.workspaceId === 'string' &&
    isBotAgent(obj.agent) &&
    typeof obj.label === 'string'
  ) {
    return {
      kind: 'switched',
      sessionId: obj.sessionId,
      previousSessionId: obj.previousSessionId,
      workspaceId: obj.workspaceId,
      agent: obj.agent,
      ...(typeof obj.model === 'string' ? { model: obj.model } : {}),
      label: obj.label
    }
  }
  return { kind: 'unmatched' }
}

export async function runMobileHandoffChat(
  client: RpcClient,
  params: { sessionId: string; targetBotId?: string; targetBotName?: string; note?: string }
): Promise<ForkHandoffChatResult> {
  const raw = await sendMobileRpc(client, 'bots.fork.handoffChat', params, ACTION_TIMEOUT_MS)
  const obj = readResultObject(raw)
  if (
    obj.kind === 'handed-off' &&
    typeof obj.sessionId === 'string' &&
    typeof obj.botId === 'string' &&
    typeof obj.botName === 'string' &&
    typeof obj.folderWorkspaceId === 'string'
  ) {
    return {
      kind: 'handed-off',
      sessionId: obj.sessionId,
      botId: obj.botId,
      botName: obj.botName,
      folderWorkspaceId: obj.folderWorkspaceId
    }
  }
  return { kind: 'unmatched' }
}

export async function runMobileFinishChat(
  client: RpcClient,
  sessionId: string
): Promise<ForkFinishChatResult> {
  const raw = await sendMobileRpc(client, 'bots.fork.finishChat', { sessionId }, FINISH_TIMEOUT_MS)
  const obj = readResultObject(raw)
  if (obj.outcome === 'archived' && typeof obj.sessionId === 'string') {
    return { outcome: 'archived', sessionId: obj.sessionId }
  }
  const items = Array.isArray(obj.items)
    ? obj.items.filter((item): item is string => typeof item === 'string')
    : []
  return {
    outcome: 'still-open',
    sessionId: typeof obj.sessionId === 'string' ? obj.sessionId : sessionId,
    items,
    reply: typeof obj.reply === 'string' ? obj.reply : ''
  }
}

export async function tryHandleMobileForkChatNlCommand({
  client,
  sessionId,
  text,
  showToast,
  openChat
}: {
  client: RpcClient | null
  sessionId: string | null
  text: string
  showToast?: (message: string, durationMs?: number) => void
  openChat?: (target: MobileForkChatOpenTarget) => void
}): Promise<boolean> {
  if (!client || !sessionId) {
    return false
  }
  const command = parseChatNlCommand(text)
  if (!command) {
    return false
  }
  try {
    if (command.kind === 'switch') {
      const result = await runMobileSwitchChatModel(client, {
        sessionId,
        query: command.target
      })
      if (result.kind === 'unmatched') {
        return false
      }
      showToast?.(
        translate('fork.switchModel.switched', 'Switched to {{label}}', { label: result.label })
      )
      if (result.kind === 'switched') {
        openChat?.({ kind: 'chat', sessionId: result.sessionId })
      }
      return true
    }

    const result = await runMobileHandoffChat(client, {
      sessionId,
      targetBotName: command.targetBot,
      ...(command.note ? { note: command.note } : {})
    })
    if (result.kind === 'unmatched') {
      return false
    }
    showToast?.(
      translate('fork.handoffBot.handedOff', 'Handed off to {{bot}}', { bot: result.botName })
    )
    openChat?.({
      kind: 'bot-chat',
      sessionId: result.sessionId,
      folderWorkspaceId: result.folderWorkspaceId
    })
    return true
  } catch (error) {
    showToast?.(
      mobileForkActionErrorText(
        error,
        translate('fork.chatActions.failed', 'Action failed'),
        translate
      )
    )
    return true
  }
}
