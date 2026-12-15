// Closing the Chat a bot's `/new` or agent change replaces. Once it is proven stopped it will never
// read for its Runs again, so they stop naming it and a later worker ask there is told at once.
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  closeStructuredAgentSessionChild,
  type StructuredAgentSessionCloseOptions,
  type StructuredAgentSessionCloseOutcome
} from '../runtime/agent-session/lifecycle/structured-agent-session-close'
import { retireChatRuns } from '../runtime/orchestration/db/runs/retired-coordinator-runs'
import { retireChatGrant } from '../fork-bots/fork-session-grants'

export type BotChatCloseOptions = Pick<
  StructuredAgentSessionCloseOptions,
  'admitClose' | 'openForAdmit' | 'afterStoppedInLane'
>

export type BotChatResetOptions = BotChatCloseOptions & {
  /** Refuse reset if the bot's Home Chat already moved to another session before the lock ran. */
  expectedSessionId?: string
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

export async function closeBotHomeForReset(
  host: { deps: { store: { getConversation: (id: string) => unknown } } },
  bot: { chatSessionId: string | null },
  closeChat: (sessionId: string, options?: BotChatCloseOptions) => Promise<Closed>,
  options?: BotChatResetOptions
): Promise<void> {
  if (options?.expectedSessionId !== undefined && bot.chatSessionId !== options.expectedSessionId) {
    throw new BotChatCloseRefusedError(
      `bot_chat_changed: Home Chat moved from ${options.expectedSessionId} before reset.`
    )
  }
  if (bot.chatSessionId && host.deps.store.getConversation(bot.chatSessionId)) {
    const closed = await closeChat(bot.chatSessionId, botChatCloseOptionsOf(options))
    if (!closed.stopped) {
      if (closed.refusedByAdmission) {
        throw new BotChatCloseRefusedError(closed.reason ?? 'Home Chat close was refused.')
      }
      throw new Error(`bot_chat_close_failed: ${closed.reason ?? 'unknown'}`)
    }
  } else if (options?.admitClose) {
    throw new BotChatCloseRefusedError(
      'bot_chat_unavailable: Home Chat record disappeared before reset.'
    )
  }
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
