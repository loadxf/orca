// Suggest next message: when a person's turn in a chat ends cleanly, the host has an agent write the
// message they will likely send next and offers it to the chat's composers. Never sent by Orca.
import { randomUUID } from 'node:crypto'
import type {
  AgentSessionPromptSuggestion,
  AgentSessionStatusSummary
} from '../../../shared/agent-session/agent-session-wire'
import type { AgentReadEntry } from '../../../shared/agent-conversations/agent-conversation-contracts'
import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import type { StructuredAgentSessionStatusObserverOptions } from '../agent-session-wire/observations/structured-agent-session-status-observation'
import {
  neverThrowingStructuredAgentSessionLogger,
  type StructuredAgentSessionLogger
} from '../agent-session-wire/host/structured-agent-session-logger'
import { buildSuggestedReplyPrompt, readSuggestedReplyText } from './suggested-reply-prompt'

export const SUGGESTED_REPLY_TIMEOUT_MS = 60_000
const MAX_TRACKED_SESSIONS = 512

export type StructuredSuggestedRepliesDeps = {
  /** The host's Suggest next message switch, read at each step so turning it off stops a run. */
  enabled: () => boolean
  /** Some reader asked for suggested replies, so one would be seen. */
  wanted: (sessionId: string) => boolean
  getRecord: (sessionId: string) => AgentSessionRecord | null
  /** An orchestration worker, which its coordinator answers, not a person. */
  isWorkerChat: (record: AgentSessionRecord) => boolean
  /** A bot's own background run (Look around, Tidy-up, a review), never a chat. */
  isBotBackgroundRun: (record: AgentSessionRecord) => boolean
  /** The end of the conversation, the ended turn's opener always in it; null unless a person
   *  typed that opener in Orca (not Orca's own Finalize or continue, nor an agent's message). */
  readEndedTurn: (sessionId: string) => Promise<readonly AgentReadEntry[] | null>
  /** The tool-free agent's raw answer; null when it could not run. Abort stops it. */
  generate: (
    record: AgentSessionRecord,
    prompt: string,
    signal: AbortSignal
  ) => Promise<string | null>
  publish: (sessionId: string, suggestion: AgentSessionPromptSuggestion | null) => void
  logger: StructuredAgentSessionLogger
  timeoutMs?: number
  newId?: () => string
}

type Status = AgentSessionStatusSummary['status']

/** A turn this host watched run ended with the provider's success: not failed, stopped or cut. */
export function endsCleanTurn(
  previous: Status | undefined,
  summary: Pick<AgentSessionStatusSummary, 'status' | 'turnOutcome'>,
  replay: boolean
): boolean {
  return (
    !replay &&
    previous === 'working' &&
    summary.status === 'idle' &&
    summary.turnOutcome === 'success'
  )
}

export function createStructuredSuggestedReplies(deps: StructuredSuggestedRepliesDeps) {
  const logger = neverThrowingStructuredAgentSessionLogger(deps.logger)
  const statuses = new Map<string, Status>()
  const runs = new Map<string, AbortController>()
  const published = new Set<string>()

  const noteStatus = (sessionId: string, status: Status): void => {
    statuses.delete(sessionId)
    statuses.set(sessionId, status)
    for (const oldest of statuses.keys()) {
      if (statuses.size <= MAX_TRACKED_SESSIONS) {
        break
      }
      statuses.delete(oldest)
      published.delete(oldest)
    }
  }

  const cancelRun = (sessionId: string): void => {
    runs.get(sessionId)?.abort()
    runs.delete(sessionId)
  }

  const withdraw = (sessionId: string): void => {
    cancelRun(sessionId)
    if (published.delete(sessionId)) {
      deps.publish(sessionId, null)
    }
  }

  const allowed = (record: AgentSessionRecord): boolean =>
    // A WSL chat's agents live in the distro, which the tool-free run can't reach.
    record.location.wslDistro === null &&
    !deps.isWorkerChat(record) &&
    !deps.isBotBackgroundRun(record)

  async function suggest(sessionId: string): Promise<void> {
    const record = deps.getRecord(sessionId)
    if (!deps.enabled() || !deps.wanted(sessionId) || !record || !allowed(record)) {
      return
    }
    cancelRun(sessionId)
    const run = new AbortController()
    runs.set(sessionId, run)
    const timer = setTimeout(() => run.abort(), deps.timeoutMs ?? SUGGESTED_REPLY_TIMEOUT_MS)
    const current = (): boolean =>
      !run.signal.aborted && statuses.get(sessionId) === 'idle' && deps.enabled()
    try {
      const conversation = await deps.readEndedTurn(sessionId)
      const prompt = conversation ? buildSuggestedReplyPrompt(conversation) : null
      if (!prompt || !current()) {
        return
      }
      const output = await deps.generate(record, prompt, run.signal)
      const text = output === null ? null : readSuggestedReplyText(output)
      if (text && current()) {
        published.add(sessionId)
        deps.publish(sessionId, { id: (deps.newId ?? randomUUID)(), text, origin: 'orca' })
      }
    } catch (error) {
      logger.warn('Suggested reply failed', { scope: 'suggested-reply', sessionId, error })
    } finally {
      clearTimeout(timer)
      if (runs.get(sessionId) === run) {
        runs.delete(sessionId)
      }
    }
  }

  const observe = (
    summary: AgentSessionStatusSummary,
    options: StructuredAgentSessionStatusObserverOptions
  ): void => {
    const { sessionId } = summary
    const previous = statuses.get(sessionId)
    noteStatus(sessionId, summary.status)
    if (summary.status !== 'idle') {
      // A new turn (a send from any device) or a prompt makes a suggestion stale.
      withdraw(sessionId)
      return
    }
    if (endsCleanTurn(previous, summary, options.replay)) {
      void suggest(sessionId)
    }
  }
  /** /clear and rewind change what the run read: stop it. Their own clear withdraws a shown one. */
  const cancel = (sessionId: string): void => {
    cancelRun(sessionId)
    published.delete(sessionId)
  }
  return Object.assign(observe, { cancel })
}
