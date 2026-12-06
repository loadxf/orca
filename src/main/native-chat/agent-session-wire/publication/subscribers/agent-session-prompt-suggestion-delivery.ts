import type {
  AgentSessionPromptSuggestion,
  AgentSessionSubscribeEvent
} from '../../../../../shared/agent-session/agent-session-wire'
import type { Subscriber } from './agent-session-subscribe-input'
import { emptyAgentSessionBatch } from './agent-session-empty-batch'
import { rememberLatestPerSession } from './structured-agent-session-activity-retention'

type PromptSuggestionDeliveryPort = {
  subscribers: (sessionId: string) => readonly Subscriber[]
  send: (subscriber: Subscriber, event: () => AgentSessionSubscribeEvent) => void
  now: () => number
  /** The session gained its first, or lost its last, subscriber that shows suggestions. */
  onInterestChanged: (sessionId: string, wanted: boolean) => void
}

/** Each session's latest suggestion, sent only to subscribers that show suggestions: the agent's
 *  own guesses to those that show them, Orca's suggested replies also to those that ask for them. */
export class AgentSessionPromptSuggestionDelivery {
  private readonly bySession = new Map<string, AgentSessionPromptSuggestion>()
  private readonly wanted = new Set<string>()

  constructor(private readonly port: PromptSuggestionDeliveryPort) {}

  publish(sessionId: string, suggestion: AgentSessionPromptSuggestion | null): void {
    // A clear always goes out: a reader may hold one this map already evicted.
    if (suggestion && this.bySession.get(sessionId)?.id === suggestion.id) {
      return
    }
    rememberLatestPerSession(this.bySession, sessionId, suggestion)
    for (const subscriber of this.port.subscribers(sessionId)) {
      this.send(subscriber, suggestion)
    }
  }

  /** A reader asked for Orca's suggested replies, so one would be seen. */
  wantsSuggestedReplies(sessionId: string): boolean {
    return this.port
      .subscribers(sessionId)
      .some((subscriber) => subscriber.showsSuggestedReplies === true)
  }

  /** The agent's own guess, or its clear at a turn's open. Orca's suggested reply owns the channel
   *  while it shows: a late guess never replaces it, and Orca withdraws it itself when a turn opens. */
  publishAgentGuess(sessionId: string, suggestion: AgentSessionPromptSuggestion | null): void {
    if (this.bySession.get(sessionId)?.origin !== 'orca') {
      this.publish(sessionId, suggestion)
    }
  }

  /** Restates the retained value after the opening frames; a resumed reader may hold a stale one. */
  opened(subscriber: Subscriber): void {
    this.send(subscriber, this.bySession.get(subscriber.sessionId) ?? null)
    this.reconcile(subscriber.sessionId)
  }

  /** Recounted from the live set, so a subscriber replaced under the same id cannot leave it stale. */
  reconcile(sessionId: string): void {
    const wanted = this.port
      .subscribers(sessionId)
      .some((subscriber) => subscriber.showsPromptSuggestions)
    if (wanted === this.wanted.has(sessionId)) {
      return
    }
    if (wanted) {
      this.wanted.add(sessionId)
    } else {
      this.wanted.delete(sessionId)
    }
    this.port.onInterestChanged(sessionId, wanted)
  }

  private send(subscriber: Subscriber, suggestion: AgentSessionPromptSuggestion | null): void {
    if (!subscriber.showsPromptSuggestions && !subscriber.showsSuggestedReplies) {
      return
    }
    // A reader of Orca's replies only hears an agent's guess as a clear of the reply it may hold.
    const shown =
      suggestion && (subscriber.showsPromptSuggestions || suggestion.origin === 'orca')
        ? suggestion
        : null
    const hostNow = this.port.now()
    this.port.send(subscriber, () => ({
      type: 'batch',
      sessionId: subscriber.sessionId,
      batch: emptyAgentSessionBatch(subscriber.cursor),
      fence: subscriber.fence,
      hostNow,
      promptSuggestion: shown
    }))
  }
}
