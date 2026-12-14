// Mail a bot-request card already shows (its answer, or Orca's word that none came): the chat folds
// the "Message from" card for it into the request card, as the desktop does.
import { useSyncExternalStore } from 'react'
import type { AgentMessageSource } from '../../../../../../src/shared/agent-session/journal/agent-session-message-source'
import type { NativeChatMessage } from '../../../../../../src/shared/native-chat/native-chat-types'
import { mailNoticeMessageIds } from '../../../../../../src/shared/bots/bot-request-card-view'

const folded = new Set<string>()
const listeners = new Set<() => void>()

export function foldMobileBotRequestMail(ids: readonly string[]): void {
  const fresh = ids.filter((id) => !folded.has(id))
  if (fresh.length === 0) {
    return
  }
  for (const id of fresh) {
    folded.add(id)
  }
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function foldedIntoBotRequest(from: AgentMessageSource | undefined): boolean {
  const mail = mailNoticeMessageIds(from)
  return mail.length > 0 && mail.every((messageId) => folded.has(messageId))
}

/** Whether every message a mail card points at is shown on a request card. */
export function useMobileFoldedIntoBotRequest(from: AgentMessageSource | undefined): boolean {
  // The row's own answer is the snapshot, so a fold elsewhere re-renders no other row.
  return useSyncExternalStore(
    subscribe,
    () => foldedIntoBotRequest(from),
    () => false
  )
}

/** Whether a transcript row is mail folded into a request card, which the row then draws as nothing. */
export function mobileRowFoldedIntoBotRequest(message: NativeChatMessage): boolean {
  return foldedIntoBotRequest(
    message.role === 'user' || message.agentStart ? message.from : undefined
  )
}

/** Grows with each fold, so a reader of `mobileRowFoldedIntoBotRequest` knows to read again. */
export function useMobileBotRequestFoldCount(): number {
  return useSyncExternalStore(
    subscribe,
    () => folded.size,
    () => 0
  )
}
