import type {
  AgentJournalMessageItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { assistantChatTaintTime } from './assistant-always-allow'
import {
  recordedSend,
  rememberReceiptedOwnerInput,
  type AssistantInputStore
} from './assistant-input-sends'

const launches = new BoundedMap<string, { token: string; taint: number }>({ maxEntries: 256 })

export function isStandaloneWillyRequest(blocks: AgentJournalMessageItem['blocks']): boolean {
  if (!blocks.every((block) => block.type === 'text')) {
    return false
  }
  const words = blocks
    .map(({ text }) => text)
    .join(' ')
    .trim()
  const clauses = words
    .split(/[.!?,;]+/)
    .map((part) => part.trim())
    .filter(Boolean)
  return (
    /[\p{L}\p{N}]/u.test(words) &&
    !clauses.every((part) =>
      /^(?:please\s+)?(?:yes|yeah|yep|ok(?:ay)?|sure|agreed|approved?|confirm(?:ed)?|continue|go ahead|do it|proceed)$/i.test(
        part
      )
    )
  )
}

export async function taintedOwnerOpening(
  store: AssistantInputStore,
  sessionId: string,
  submission: AgentJournalSubmission,
  body: AgentJournalMessageItem
): Promise<number | undefined> {
  const taint = assistantChatTaintTime(sessionId)
  if (!Number.isFinite(taint)) {
    return undefined
  }
  await rememberReceiptedOwnerInput(store, sessionId, submission, body)
  return recordedSend(store, sessionId, submission, body)?.localOwner ? taint : undefined
}

export function noteCleanWillyLaunch(sessionId: string, token: string, taint: number): void {
  launches.set(sessionId, { token, taint })
}

export function cleanWillyLaunch(
  sessionId: string,
  token: string | null | undefined
): number | undefined {
  const launch = launches.peek(sessionId)
  return launch?.token === token ? launch?.taint : undefined
}
