// Orca's own commands that read a bot's memory or chats ask the sharing rules (fork-memory-sharing.ts)
// through these, so one function answers for every one of them (plan 9.3 part 1).
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { assertForkMayReadBot, forkMayReadBot } from '../../../fork-bots/fork-memory-sharing'
import { forkBotOfSession } from '../../../fork-bots/fork-session-bot'
import type { RpcContext } from '../core'
import { forkSettingsOf } from './fork-bots-settings-methods'
import type { BotMemoryHistoryView } from '../../../../shared/bots/bot-memory-history'
import { sharedMemoryHistory } from '../../../fork-bots/fork-shared-memory'
import { assistantBotId } from '../../../fork-assistant/assistant-mark'
import { botHomeFolder } from '../../../bots/bot-home'
import { isPathInsideOrEqual } from '../../../../shared/file-access/cross-platform-path'

type ReadContext = Pick<RpcContext, 'runtime' | 'caller'>

export const FORK_APP_ONLY_READ = 'fork_app_only_read'

export function assertForkReadsBot(context: ReadContext, botId: string): void {
  const { store, catalog } = forkSettingsOf(context.runtime)
  assertForkMayReadBot(store, catalog, forkCallerOf(context), botId)
}

/** Whether the caller may read the bot's memory and chats; the owner reads every bot's. */
export function forkReadsBot(context: ReadContext): (botId: string) => boolean {
  const caller = forkCallerOf(context)
  if (caller.kind === 'owner') {
    return () => true
  }
  const { store, catalog } = forkSettingsOf(context.runtime)
  return (botId) => forkMayReadBot(store, catalog, caller, botId)
}

/** The bots a read may answer for: undefined (as asked) for the owner, else those it may read. */
export function forkReadableBotIds(
  context: ReadContext,
  botIds: readonly string[] | undefined
): readonly string[] | undefined {
  if (forkCallerOf(context).kind === 'owner') {
    return botIds
  }
  const reads = forkReadsBot(context)
  return (botIds ?? context.runtime.bots.list().map((bot) => bot.id)).filter(reads)
}

/** A chat read by its session id: a bot's chat, or an agent a bot's chat started, answers by that
 *  bot's sharing; a caller always reads its own session. */
export async function assertForkReadsChat(context: ReadContext, sessionId: string): Promise<void> {
  const caller = forkCallerOf(context)
  if (caller.kind === 'owner' || (caller.kind === 'bot' && caller.sessionId === sessionId)) {
    return
  }
  // Installs the lookup of a session's bot, which the bots wiring sets up with the chat host.
  await context.runtime.ensureStructuredAgentSessionHost()
  const owner = forkBotOfSession(sessionId)
  if (owner) {
    assertForkReadsBot(context, owner.botId)
  }
}

/** Decision 35, for reads that ask no sharing rule today: the assistant's chat, or an agent it
 *  started, is read only by the owner and the assistant itself. */
export async function assertForkReadsAssistantChat(
  context: ReadContext,
  sessionId: string | null | undefined
): Promise<void> {
  const assistantId = assistantBotId()
  if (!assistantId || !sessionId) {
    return
  }
  await context.runtime.ensureStructuredAgentSessionHost()
  if (forkBotOfSession(sessionId)?.botId === assistantId) {
    await assertForkReadsChat(context, sessionId)
  }
}

/** A worker read by its dispatch: one the assistant's chat started is read only by it and the owner. */
export function readsAssistantWorker<
  P extends { dispatch: string },
  C extends ReadContext & {
    runtime: { getOrchestrationDb(): { getDispatchContextById(id: string): unknown } }
  },
  R
>(handler: (params: P, context: C) => Promise<R>): (params: P, context: C) => Promise<R> {
  return async (params, context) => {
    const dispatch = context.runtime.getOrchestrationDb().getDispatchContextById(params.dispatch)
    const creator =
      typeof dispatch === 'object' && dispatch !== null
        ? Object.getOwnPropertyDescriptor(dispatch, 'creator_orca_session_id')?.value
        : undefined
    await assertForkReadsAssistantChat(context, typeof creator === 'string' ? creator : null)
    return handler(params, context)
  }
}

/** The same for what runs in the assistant's home folder, such as a terminal. */
export function assertForkReadsAssistantHome(context: ReadContext, folderPath: string): void {
  const assistantId = assistantBotId()
  const assistant = assistantId
    ? context.runtime.bots.list().find((bot) => bot.id === assistantId)
    : undefined
  if (assistant && isPathInsideOrEqual(botHomeFolder(assistant), folderPath)) {
    assertForkReadsBot(context, assistant.id)
  }
}

/** Reads the app and the phone make (a chat's raw transcript, search across every chat's history):
 *  no command an agent runs uses them, and they cannot tell whose chat a file is, so an agent is
 *  refused. */
export function assertForkAppRead(context: ReadContext, what: string): void {
  if (forkCallerOf(context).kind !== 'owner') {
    throw new Error(`${FORK_APP_ONLY_READ}: ${what} is read only in the Orca app.`)
  }
}

/** A bot's memory history as the caller gets it: whole for the owner and the bot itself, else as it
 *  is shared (fork-shared-memory.ts). */
export function forkMemoryHistoryFor(
  context: ReadContext,
  botId: string,
  rows: readonly BotMemoryHistoryView[]
): readonly BotMemoryHistoryView[] {
  const caller = forkCallerOf(context)
  return caller.kind === 'owner' || (caller.kind === 'bot' && caller.botId === botId)
    ? rows
    : sharedMemoryHistory(rows)
}
