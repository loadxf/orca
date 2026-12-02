// Which agent's chat shows beside which bot chat (plan 11). Kept for this window's run only.
import { useSyncExternalStore } from 'react'
import type { AgentType } from '../../../../shared/agent-status/contracts/agent-status-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type BesideAgentChat = {
  sessionId: string
  /** The agent's own chat tab, when this window has it; the panel's view shares its tab state. */
  tabId: string | null
  agent: AgentType
  title: string
  target: RuntimeClientTarget
  /** The row's own open: switches to the agent's workspace, as a click on the row does. */
  openInWorkspace: (() => void) | undefined
}

const shown = new Map<string, BesideAgentChat>()
const listeners = new Set<() => void>()

function changed(): void {
  listeners.forEach((listener) => listener())
}

/** `chatSessionIds`: every id the bot chat's tab may carry (its first session and the live one after a /clear). */
export function showBesideChat(chatSessionIds: readonly string[], agent: BesideAgentChat): void {
  for (const id of chatSessionIds) {
    shown.set(id, agent)
  }
  changed()
}

/** Closes the panel under every id its bot chat was shown with. */
export function closeBesideChat(entry: BesideAgentChat): void {
  for (const [chatId, agent] of shown) {
    if (agent === entry) {
      shown.delete(chatId)
    }
  }
  changed()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useBesideAgentChat(chatSessionId: string): BesideAgentChat | null {
  return useSyncExternalStore(subscribe, () => shown.get(chatSessionId) ?? null)
}
