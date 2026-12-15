// Closing the Chat a bot's `/new` or agent change replaces. Once it is proven stopped it will never
// read for its Runs again, so they stop naming it and a later worker ask there is told at once.
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  closeStructuredAgentSessionChild,
  type StructuredAgentSessionCloseOptions,
  type StructuredAgentSessionCloseOutcome
} from '../runtime/agent-session/lifecycle/structured-agent-session-close'
import type { AgentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { clearedInto } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { retireChatRuns } from '../runtime/orchestration/db/runs/retired-coordinator-runs'
import { retireChatGrant } from '../fork-bots/fork-session-grants'

export type BotChatCloseOptions = Pick<
  StructuredAgentSessionCloseOptions,
  'admitClose' | 'openForAdmit' | 'afterStoppedInLane'
>

export type BotChatResetOptions = BotChatCloseOptions & {
  /** Refuse reset if the bot's live Home Chat moved to another session before the lock ran. */
  expectedSessionId?: string
  /** Invoked immediately after `setChatSession` commits the bot's move to the new Home Chat. */
  onHomeSwitched?: (newSessionId: string) => void
}

export class BotChatCloseRefusedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BotChatCloseRefusedError'
  }
}

export function botChatCloseOptionsOf(
  options?: BotChatResetOptions
): BotChatCloseOptions | undefined {
  if (!options?.admitClose && !options?.openForAdmit && !options?.afterStoppedInLane) {
    return undefined
  }
  return {
    ...(options.admitClose ? { admitClose: options.admitClose } : {}),
    ...(options.openForAdmit ? { openForAdmit: options.openForAdmit } : {}),
    ...(options.afterStoppedInLane ? { afterStoppedInLane: options.afterStoppedInLane } : {})
  }
}

type BotHomeConversationStore = {
  getConversation: (
    id: string
  ) => Pick<AgentSessionConversationView, 'conversationCommand'> | null | undefined
}

/** Follow committed `/clear` pointers from a bot's stored Home Chat root to its live successor. */
export function resolveBotHomeLiveSessionId(
  store: BotHomeConversationStore,
  chatSessionId: string
): string {
  const visited = new Set<string>([chatSessionId])
  let current = chatSessionId
  for (;;) {
    const record = store.getConversation(current)
    const next = record ? clearedInto(record) : null
    if (!next || visited.has(next)) {
      return current
    }
    visited.add(next)
    current = next
  }
}

export async function closeBotHomeForReset(
  host: { deps: { store: BotHomeConversationStore } },
  bot: { chatSessionId: string | null },
  closeChat: (sessionId: string, options?: BotChatCloseOptions) => Promise<Closed>,
  options?: BotChatResetOptions
): Promise<string | null> {
  const liveSessionId = bot.chatSessionId
    ? resolveBotHomeLiveSessionId(host.deps.store, bot.chatSessionId)
    : null
  if (options?.expectedSessionId !== undefined && liveSessionId !== options.expectedSessionId) {
    throw new BotChatCloseRefusedError(
      `bot_chat_changed: Home Chat moved from ${options.expectedSessionId} before reset.`
    )
  }
  if (liveSessionId && host.deps.store.getConversation(liveSessionId)) {
    const closed = await closeChat(liveSessionId, botChatCloseOptionsOf(options))
    if (!closed.stopped) {
      if (closed.refusedByAdmission) {
        throw new BotChatCloseRefusedError(closed.reason ?? 'Home Chat close was refused.')
      }
      throw new Error(`bot_chat_close_failed: ${closed.reason ?? 'unknown'}`)
    }
    return liveSessionId
  } else if (options?.admitClose) {
    throw new BotChatCloseRefusedError(
      'bot_chat_unavailable: Home Chat record disappeared before reset.'
    )
  }
  return liveSessionId
}

type Closed = Pick<StructuredAgentSessionCloseOutcome, 'stopped' | 'refusedByAdmission' | 'reason'>

/** Stops a bot's conversation and removes its tab; its history stays. */
export function closeBotSession(
  runtime: OrcaRuntimeService,
  sessionId: string,
  options?: BotChatCloseOptions
): ReturnType<typeof closeStructuredAgentSessionChild> {
  return closeStructuredAgentSessionChild(sessionId, { runtime, ...options })
}

export async function closeReplacedBotChat(
  runtime: OrcaRuntimeService,
  sessionId: string,
  close: (
    sessionId: string,
    options: StructuredAgentSessionCloseOptions & { runtime: OrcaRuntimeService }
  ) => Promise<Closed> = closeStructuredAgentSessionChild,
  options?: BotChatCloseOptions
): Promise<Closed> {
  const closed = await close(sessionId, { runtime, ...options })
  if (closed.stopped) {
    retireChatRuns(runtime, sessionId)
    retireChatGrant(sessionId)
  }
  return closed
}

/** `/new` and an agent change alike: nothing reads the replaced Chat's unread mail again. */
export async function dropReplacedChatMail(
  runtime: OrcaRuntimeService,
  botId: string,
  replaced: string | null
): Promise<void> {
  if (replaced) {
    // Loaded here: the request outcomes reach bot groups, which open Chats through this module.
    const { dropUnreadBotRequests } =
      await import('../runtime/rpc/methods/orchestration/messaging/bot-request-outcome')
    await dropUnreadBotRequests(runtime, botId, 'new-chat', replaced)
  }
}
