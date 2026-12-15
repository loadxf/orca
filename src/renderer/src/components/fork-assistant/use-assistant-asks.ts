import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { readBots } from '@/lib/bot-catalog-snapshot'
import {
  ASSISTANT_ASK_STALE_MS,
  type AssistantAsk,
  type AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'
import {
  authorizedRecovery,
  getAssistantAskProcessing,
  getAssistantAskRecovery,
  reconcileAssistantAskRead,
  startAssistantAskRead,
  subscribeAssistantAskProcessing,
  subscribeAssistantAskRecovery
} from './assistant-ask-decisions'

export { answerAssistantAsk, type AssistantAskChoice } from './assistant-ask-decisions'

const EMPTY_ASKS: readonly AssistantAsk[] = []

/** Data is always read at the host with this scope. Each mounted consumer refreshes independently. */
export function useAssistantAsks(scope: AssistantAskScope | null) {
  const botId = scope && 'botId' in scope ? scope.botId : null
  const sessionId = scope && 'sessionId' in scope ? scope.sessionId : null
  const scopeKey = sessionId ? `session:${sessionId}` : botId ? `bot:${botId}` : null
  const [read, setRead] = useState<{
    key: string
    sequence: number
    asks: readonly AssistantAsk[]
    failed: boolean
  }>()
  const [retry, setRetry] = useState(0)
  const currentProcessing = useSyncExternalStore(
    subscribeAssistantAskProcessing,
    getAssistantAskProcessing
  )
  const recoverySnapshot = useSyncExternalStore(
    subscribeAssistantAskRecovery,
    getAssistantAskRecovery
  )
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
      const sequence = startAssistantAskRead()
      window.clearTimeout(expiryTimer)
      void api.listAsks(requestScope).then(
        (asks) => {
          if (generation !== request) {
            return
          }
          reconcileAssistantAskRead(requestScope, sequence, asks)
          setRead({ key: scopeKey, sequence, asks, failed: false })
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
            reconcileAssistantAskRead(requestScope, sequence, EMPTY_ASKS)
            setRead({ key: scopeKey, sequence, asks: EMPTY_ASKS, failed: true })
          }
        }
      )
    }
    const stop = api.onChanged(refresh)
    const stopBusy = subscribeAssistantAskProcessing(refresh)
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
  const scopedSequence = read?.key === scopeKey ? read.sequence : 0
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
    const asks: AssistantAsk[] = []
    const unconfirmed: AssistantAsk[] = []
    for (const ask of scopedAsks) {
      if (currentProcessing.has(ask.id)) {
        continue
      }
      const decision = recoverySnapshot.decision(ask.id)
      const recovery = decision?.recovery
      if (
        recovery
          ? decision.fingerprint === ask.fingerprint &&
            scopeKey &&
            authorizedRecovery(recovery, scopeKey, ask, scopedSequence)
          : decision?.fingerprint !== ask.fingerprint
      ) {
        asks.push(ask)
      } else if (
        recovery &&
        (ask.status === 'waiting' || ask.status === 'running' || ask.status === 'interrupted')
      ) {
        unconfirmed.push(ask)
      }
    }
    return {
      asks,
      inFlight,
      unconfirmed
    }
  }, [botId, sessionId, scopedAsks, scopedSequence, scopeKey, currentProcessing, recoverySnapshot])
  return {
    ...rows,
    failed: read?.key === scopeKey && read.failed,
    retry: () => setRetry((current) => current + 1)
  }
}
