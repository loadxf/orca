import { useSyncExternalStore } from 'react'
import type { ForkBotsApi } from '../../../../../preload/api/fork-bots/fork-bots-api'
import {
  ASSISTANT_ASK_STALE_MS,
  type AssistantAsk
} from '../../../../../shared/fork-assistant/assistant-asks'

type AskBridge = Pick<ForkBotsApi, 'listAsks' | 'onChanged' | 'approveAsk' | 'declineAsk'>
const EMPTY: readonly AssistantAsk[] = []

/** A window's observation of the owner queue. The host still decides which requests exist and claims them. */
export function observeAssistantApprovals(api: AskBridge) {
  let asks = EMPTY
  let revision = 0
  let stopped = false
  let expiry: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()
  const answering = new Set<string>()

  const publish = (next: readonly AssistantAsk[]): void => {
    asks = next
    listeners.forEach((listener) => listener())
  }
  const refresh = async (): Promise<void> => {
    if (stopped) {
      return
    }
    const request = ++revision
    try {
      const listed = await api.listAsks()
      if (stopped || revision !== request) {
        return
      }
      const now = Date.now()
      const waiting = listed.filter(
        (ask) => ask.status === 'waiting' && now - ask.createdAt < ASSISTANT_ASK_STALE_MS
      )
      clearTimeout(expiry)
      const next = Math.min(...waiting.map((ask) => ask.createdAt + ASSISTANT_ASK_STALE_MS))
      if (Number.isFinite(next)) {
        expiry = setTimeout(
          () => {
            publish(asks.filter((ask) => Date.now() - ask.createdAt < ASSISTANT_ASK_STALE_MS))
            void refresh()
          },
          Math.max(0, next - now)
        )
      }
      publish(waiting.length === 0 ? EMPTY : waiting)
    } catch (error) {
      if (!stopped && revision === request) {
        clearTimeout(expiry)
        publish(EMPTY)
        console.warn('Could not read assistant approvals', error)
      }
    }
  }

  const changed = api.onChanged(() => void refresh())
  void refresh()
  return {
    read: () => asks,
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async answer(ask: AssistantAsk, approve: boolean): Promise<void> {
      if (answering.has(ask.id)) {
        throw new Error('A decision is already being sent for this request.')
      }
      answering.add(ask.id)
      try {
        await refresh()
        if (
          stopped ||
          !asks.some((pending) => pending.id === ask.id && pending.fingerprint === ask.fingerprint)
        ) {
          throw new Error('This request is no longer waiting for your decision.')
        }
        const decision = (approve ? api.approveAsk : api.declineAsk)({ id: ask.id })
        // A claim can remove the ask before an approved action finishes running.
        void refresh()
        const answer = await decision
        if (!answer.ok) {
          throw new Error(answer.message)
        }
      } finally {
        await refresh()
        answering.delete(ask.id)
      }
    },
    stop(): void {
      stopped = true
      clearTimeout(expiry)
      changed()
    }
  }
}

let observation: ReturnType<typeof observeAssistantApprovals> | undefined
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((listener) => listener())

export function watchAssistantApprovals(): () => void {
  const api = window.api?.forkBots
  if (!api) {
    return () => {}
  }
  const current = observeAssistantApprovals(api)
  observation = current
  const unsubscribe = current.subscribe(emit)
  emit()
  return () => {
    unsubscribe()
    current.stop()
    if (observation === current) {
      observation = undefined
      emit()
    }
  }
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const read = (): readonly AssistantAsk[] => observation?.read() ?? EMPTY

export function useAssistantApprovals(): readonly AssistantAsk[] {
  return useSyncExternalStore(subscribe, read, read)
}

export async function answerAssistantApproval(ask: AssistantAsk, approve: boolean): Promise<void> {
  if (!observation) {
    throw new Error('Review this request in the Orca desktop window.')
  }
  await observation.answer(ask, approve)
}
