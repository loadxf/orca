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

function agentMailFrom(message: NativeChatMessage): AgentMessageSource | undefined {
  return message.role === 'user' || message.agentStart ? message.from : undefined
}

/** The agent mail a row draws (`from`), and whether a request card shows it instead (`folded`).
 *  `transcript`: the fold the transcript read with the row's joins, which a held page keeps. */
export function useMobileRowAgentMail(
  message: NativeChatMessage,
  transcript?: boolean
): { from: AgentMessageSource | undefined; folded: boolean } {
  const from = agentMailFrom(message)
  // The row's own answer is the snapshot, so a fold elsewhere re-renders no other row.
  const live = useSyncExternalStore(
    subscribe,
    () => foldedIntoBotRequest(from),
    () => false
  )
  return { from, folded: transcript ?? live }
}

/** Whether a transcript row is mail folded into a request card, which the row then draws as nothing. */
export function mobileRowFoldedIntoBotRequest(message: NativeChatMessage): boolean {
  return foldedIntoBotRequest(agentMailFrom(message))
}

/** Grows with each fold, so a reader of `mobileRowFoldedIntoBotRequest` knows to read again. */
export function useMobileBotRequestFoldCount(): number {
  return useSyncExternalStore(
    subscribe,
    () => folded.size,
    () => 0
  )
}
