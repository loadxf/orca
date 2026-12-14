// The turn a bot's chat is running now, from Orca's own journal: the messages it took and whether it
// is the chat's first (decision 4: a project named in the first message files that chat).
import type {
  AgentJournalRenderItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import { isRunningAgentJournalTurn } from '../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import { requireStructuredHost } from '../bots/bot-structured-host'
import { isRootTurnRecord, turnMessages } from '../bots/bot-turn-messages'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'

export type RunningChatTurn = {
  messages: AgentJournalRenderItem[]
  submissions: readonly AgentJournalSubmission[]
  /** The session's only turn so far, read from its whole journal. */
  firstOfSession: boolean
}

export const NO_RUNNING_TURN = 'no_running_turn'

/** The running turn of a read; null when the newest turn has ended (or none was read). */
export function runningTurnOf(
  items: readonly AgentJournalRenderItem[],
  submissions: readonly AgentJournalSubmission[],
  complete: boolean
): RunningChatTurn | null {
  const turns = items.filter(isRootTurnRecord)
  const turn = turns.at(-1)
  if (!turn || !isRunningAgentJournalTurn(turn.body)) {
    return null
  }
  const [messages = []] = turnMessages(items, submissions, [turn])
  return { messages, submissions, firstOfSession: complete && turns.length === 1 }
}

/** The session's running turn; null when its newest turn has ended. */
export async function readRunningTurn(
  runtime: OrcaRuntimeService,
  sessionId: string
): Promise<RunningChatTurn | null> {
  return readHostedRunningTurn(await requireStructuredHost(runtime), sessionId)
}

export async function readHostedRunningTurn(
  host: Pick<Awaited<ReturnType<typeof requireStructuredHost>>, 'journalReads'>,
  sessionId: string
): Promise<RunningChatTurn | null> {
  const { snapshot, complete } = await (
    await host.journalReads(sessionId)
  ).operationWindow({ latestTurns: 2, turnShape: true })
  return runningTurnOf(snapshot.items, snapshot.submissions, complete)
}

/** The caller session's running turn and its chat: a /clear successor files under its lineage root,
 *  and its turns are never the chat's first. */
export async function readCallerChatTurn(
  runtime: OrcaRuntimeService,
  sessionId: string
): Promise<{ chatId: string; turn: RunningChatTurn; firstOfChat: boolean }> {
  const chatId = createChatOrcaSessionIdResolver()(sessionId)
  const turn = await readRunningTurn(runtime, sessionId)
  if (!turn) {
    throw new Error(
      `${NO_RUNNING_TURN}: run this during the turn in which your owner named the project.`
    )
  }
  return { chatId, turn, firstOfChat: turn.firstOfSession && chatId === sessionId }
}
