import type { Bot } from '../../../src/shared/bot-types'
import { BOT_AGENTS, type BotAgent } from '../../../src/shared/bots/bot-record-schemas'
import type { BotLaunch } from '../../../src/shared/bots/bot-launch'
import type {
  ForkFinishChatResult,
  ForkHandoffChatResult,
  ForkSwitchChatModelResult
} from '../../../src/shared/fork-bots/fork-chat-actions'
import { parseChatNlCommand } from '../../../src/shared/fork-bots/chat-nl-commands'
import type { AgentSessionModelCatalogResult } from '../../../src/shared/agent-session/agent-session-wire'
import { agentPickerModels } from '../../../src/shared/agent-launch/picker/agent-launch-picker-catalog'
import { keptSetupCatalog } from '../../../src/shared/agent-launch/picker/agent-launch-kept-setup-catalog'
import { isTuiAgent } from '../../../src/shared/agent-launch/catalog/tui-agent-config'
import { formatAgentTypeLabel } from '../../../src/shared/agent-status/presentation/agent-type-label'
import { translate } from '../i18n/mobile-i18n'
import { callAgentSession } from '../session/native-chat/agent-session/mobile-structured-agent-session-rpc'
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

async function sendMobileRpc(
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
  const raw = await sendMobileRpc(client, 'bots.list', undefined, 15_000)
  if (!isRecord(raw) || !Array.isArray(raw.bots)) {
    return []
  }
  return raw.bots.filter(
    (entry): entry is Bot =>
      isRecord(entry) && typeof entry.id === 'string' && typeof entry.name === 'string'
  )
}

export async function fetchMobileAgentChoices(client: RpcClient): Promise<BotAgent[]> {
  const raw = await sendMobileRpc(client, 'bots.agentChoices', undefined, 15_000)
  if (!isRecord(raw) || !Array.isArray(raw.agents)) {
    return []
  }
  return raw.agents.filter(isBotAgent)
}

export type MobileSwitchProvider = {
  agent: BotAgent
  label: string
  /** The computer's own model list for this agent; empty when it has none saved yet. */
  models: { id: string; label: string }[]
}

const MODEL_CATALOG_TIMEOUT_MS = 20_000

/** The providers this computer can run, each with the models its saved lists name, as the
 *  desktop's model picker reads them. */
export async function fetchMobileSwitchProviders(
  client: RpcClient,
  sessionId: string
): Promise<MobileSwitchProvider[]> {
  const [choices, limit] = await Promise.all([
    fetchMobileAgentChoices(client),
    sendMobileRpc(client, 'bots.fork.continueWithModelLimit', { sessionId }, 10_000).catch(
      () => null
    )
  ])
  // Some chats may only continue on Claude; the host refuses any other pick for them.
  const onlyClaude = isRecord(limit) && limit.onlyClaude === true
  const agents = onlyClaude ? choices.filter((agent) => agent === 'claude') : choices
  return Promise.all(
    agents.map(async (agent): Promise<MobileSwitchProvider> => {
      const label = formatAgentTypeLabel(agent)
      if (!isTuiAgent(agent)) {
        return { agent, label, models: [] }
      }
      // slop-ok: an unreadable list still offers the provider, on its default model.
      const catalog = await callAgentSession<AgentSessionModelCatalogResult>(
        client,
        'agentSession.modelCatalog',
        { agent, savedOnly: true },
        MODEL_CATALOG_TIMEOUT_MS
      ).catch(() => null)
      if (!catalog) {
        return { agent, label, models: [] }
      }
      const models = agentPickerModels(
        {
          agent,
          catalog: keptSetupCatalog(agent, catalog),
          defaultSurface: 'chat',
          coherentCatalog: true
        },
        'chat'
      )
        .filter((model) => !model.hidden)
        .map((model) => ({ id: model.id, label: model.label }))
      return { agent, label, models }
    })
  )
}

/** A host refusal as the person can act on it; a phone not marked as the owner's says how to mark it. */
export function mobileForkActionErrorText(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : ''
  if (message.startsWith('fork_owner_only')) {
    return translate(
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
      mobileForkActionErrorText(error, translate('fork.chatActions.failed', 'Action failed'))
    )
    return true
  }
}
