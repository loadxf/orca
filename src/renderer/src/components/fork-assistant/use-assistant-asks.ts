import { useEffect, useState, useSyncExternalStore } from 'react'
import { translate } from '@/i18n/i18n'
import {
  ASSISTANT_ASK_STALE_MS,
  type AssistantAsk,
  type AssistantAskAnswer,
  type AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'

const EMPTY_ASKS: readonly AssistantAsk[] = []
let busy: ReadonlySet<string> = new Set()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function publish(next: ReadonlySet<string>) {
  busy = next
  listeners.forEach((listener) => listener())
}

const getBusy = () => busy

export function useAssistantAskBusy(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, getBusy)
}

export async function answerAssistantAsk(
  scope: AssistantAskScope,
  { id, fingerprint }: Pick<AssistantAsk, 'id' | 'fingerprint'>,
  choice: 'approve' | 'decline'
): Promise<AssistantAskAnswer> {
  if (busy.has(id)) {
    return {
      ok: false,
      message: translate('fork.assistant.asks.busy', 'Orca is already handling this request.')
    }
  }
  publish(new Set([...busy, id]))
  try {
    const api = window.api.forkBots
    return await (choice === 'approve'
      ? api.approveAsk({ id, scope, version: fingerprint })
      : api.declineAsk({ id, scope }))
  } finally {
    publish(new Set([...busy].filter((entry) => entry !== id)))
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
  const currentBusy = useAssistantAskBusy()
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
          const nextExpiry = Math.min(...asks.map((ask) => ask.createdAt + ASSISTANT_ASK_STALE_MS))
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

  return {
    asks: read?.key === scopeKey ? read.asks : EMPTY_ASKS,
    failed: read?.key === scopeKey && read.failed,
    busy: currentBusy,
    retry: () => setRetry((current) => current + 1)
  }
}
