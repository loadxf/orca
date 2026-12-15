import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { translate } from '@/i18n/i18n'
import { readBots } from '@/lib/bot-catalog-snapshot'
import { BoundedMap } from '../../../../shared/collections/bounded-map'
import {
  ASSISTANT_ASK_STALE_MS,
  type AssistantAsk,
  type AssistantAskAnswer,
  type AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'

const EMPTY_ASKS: readonly AssistantAsk[] = []
export type AssistantAskChoice = 'approve' | 'decline' | 'check'
type ProcessingAsk = { ask: AssistantAsk; scope: AssistantAskScope; choice: AssistantAskChoice }
let processing: ReadonlyMap<string, ProcessingAsk> = new Map()
const decisions = new BoundedMap<string, { fingerprint: string; unconfirmed: boolean }>({
  maxEntries: 1024
})
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function publish(next: ReadonlyMap<string, ProcessingAsk>) {
  processing = next
  listeners.forEach((listener) => listener())
}

const getProcessing = () => processing

export async function answerAssistantAsk(
  scope: AssistantAskScope,
  ask: AssistantAsk,
  choice: AssistantAskChoice
): Promise<AssistantAskAnswer | { ok: false; ignored: true; message: string }> {
  const { id, fingerprint } = ask
  const previous = decisions.peek(id)
  if (
    processing.has(id) ||
    (previous?.fingerprint === fingerprint && !(choice === 'check' && previous.unconfirmed))
  ) {
    return {
      ok: false,
      ignored: true,
      message: translate(
        'fork.assistant.asks.busy',
        'This review is no longer available to submit.'
      )
    }
  }
  publish(new Map(processing).set(id, { ask, scope, choice }))
  try {
    const api = window.api.forkBots
    const versioned = { id, scope, version: fingerprint }
    const result = await (choice === 'check'
      ? api.markAskChecked(versioned)
      : choice === 'approve'
        ? api.approveAsk(versioned)
        : api.declineAsk({ id, scope }))
    if (result.ok) {
      decisions.set(id, { fingerprint, unconfirmed: false })
    }
    return result
  } catch (error) {
    if (choice !== 'check') {
      decisions.set(id, { fingerprint, unconfirmed: true })
    }
    throw error
  } finally {
    const next = new Map(processing)
    next.delete(id)
    publish(next)
  }
}

/** Data is always read at the host with this scope. Each mounted consumer refreshes independently. */
export function useAssistantAsks(scope: AssistantAskScope | null) {
  const botId = scope && 'botId' in scope ? scope.botId : null
  const sessionId = scope && 'sessionId' in scope ? scope.sessionId : null
  const scopeKey = sessionId ? `session:${sessionId}` : botId ? `bot:${botId}` : null
  const [read, setRead] = useState<{
    key: string
    asks: readonly AssistantAsk[]
    failed: boolean
  }>()
  const [retry, setRetry] = useState(0)
  const currentProcessing = useSyncExternalStore(subscribe, getProcessing)
  useEffect(() => {
    const requestScope: AssistantAskScope | null = sessionId
      ? { hostId: 'local', sessionId }
      : botId
        ? { hostId: 'local', botId }
        : null
    const api = window.api.forkBots
    if (!scopeKey || !requestScope || !api) {
      return undefined
    }
    let request = 0
    let expiryTimer: number | undefined
    const refresh = () => {
      request += 1
      const generation = request
      window.clearTimeout(expiryTimer)
      void api.listAsks(requestScope).then(
        (asks) => {
          if (generation !== request) {
            return
          }
          setRead({ key: scopeKey, asks, failed: false })
          const nextExpiry = Math.min(
            ...asks
              .filter((ask) => ask.status === 'waiting')
              .map((ask) => ask.createdAt + ASSISTANT_ASK_STALE_MS)
          )
          if (Number.isFinite(nextExpiry)) {
            expiryTimer = window.setTimeout(refresh, Math.max(0, nextExpiry - Date.now()) + 1)
          }
        },
        () => {
          if (generation === request) {
            setRead({ key: scopeKey, asks: EMPTY_ASKS, failed: true })
          }
        }
      )
    }
    const stop = api.onChanged(refresh)
    const stopBusy = subscribe(refresh)
    window.addEventListener('focus', refresh)
    refresh()
    return () => {
      request += 1
      window.clearTimeout(expiryTimer)
      window.removeEventListener('focus', refresh)
      stop()
      stopBusy()
    }
  }, [scopeKey, botId, sessionId, retry])

  const scopedAsks = read?.key === scopeKey ? read.asks : EMPTY_ASKS
  const rows = useMemo(() => {
    const homeBot = sessionId
      ? readBots().find((bot) => bot.hostId === 'local' && bot.chatSessionId === sessionId)
      : undefined
    const inFlight = [...currentProcessing.values()].filter((pending) =>
      botId
        ? pending.ask.origin?.botId === botId ||
          ('botId' in pending.scope && pending.scope.botId === botId)
        : Boolean(
            sessionId &&
            (pending.ask.origin?.sessionId === sessionId ||
              (pending.ask.origin?.sessionId === null &&
                pending.ask.origin.botId === homeBot?.id) ||
              ('sessionId' in pending.scope && pending.scope.sessionId === sessionId) ||
              scopedAsks.some((ask) => ask.id === pending.ask.id))
          )
    )
    const unconfirmed = scopedAsks.filter((ask) => {
      const decision = decisions.peek(ask.id)
      return (
        ask.status !== 'interrupted' &&
        decision?.fingerprint === ask.fingerprint &&
        decision.unconfirmed
      )
    })
    return {
      asks: scopedAsks.filter((ask) => {
        const decision = decisions.peek(ask.id)
        return (
          !currentProcessing.has(ask.id) &&
          (decision?.fingerprint !== ask.fingerprint ||
            (ask.status === 'interrupted' && decision.unconfirmed))
        )
      }),
      inFlight,
      unconfirmed
    }
  }, [botId, sessionId, scopedAsks, currentProcessing])
  return {
    ...rows,
    failed: read?.key === scopeKey && read.failed,
    retry: () => setRetry((current) => current + 1)
  }
}
