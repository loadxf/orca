import { structuredSessionIdFromNotificationPane } from '../../../../src/shared/agent-session/view/structured-session-notification-pane'
import type { StructuredSessionOpenSource } from '../../../../src/shared/agent-session/view/open-structured-agent-session'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSessionRouteRequest } from '../use-session-route-request'
import type { MobileSessionTab } from './mobile-session-tabs'
import { notificationPaneTab } from './notification-pane-tab'
import type { MobileStructuredSessionOpenOutcome } from '../use-mobile-structured-session-opening'

// A reconnect can drop a request's open more than once while the session settles; past this it stays put.
const STALE_OPEN_RETRIES = 3
// A chat the host just started can reach its open before its tab does; the last try says so.
const UNREACHABLE_RETRY_MS = 1_000

// The document at / receives pane requests through shell init, except the opening tap of a session reached by an in-page hop.
// Erase every arrival to repair lost clears, but switch once per value so replay cannot undo a later tab pick.
// Retain the request until terminal inventory arrives.
export function useNotificationPaneNavigation({
  sessionTabs,
  terminalsLoaded,
  connState,
  switchSessionTab,
  worktreeId,
  openNativeSession,
  selectedSessionTabIdRef,
  pendingSelectionRef
}: {
  sessionTabs: MobileSessionTab[]
  terminalsLoaded: boolean
  connState?: string
  switchSessionTab: (tab: MobileSessionTab) => void
  worktreeId?: string
  openNativeSession?: (
    source: StructuredSessionOpenSource,
    options?: { retriesUnreachable?: boolean }
  ) => Promise<MobileStructuredSessionOpenOutcome>
  /** The phone's own picks: one made while a retry waits cancels it. */
  selectedSessionTabIdRef?: { readonly current: string | null }
  pendingSelectionRef?: { readonly current: unknown }
}) {
  const request = useSessionRouteRequest('paneKey')
  const applied = useRef<typeof request>(null)
  const retries = useRef<{ request: typeof request; count: number }>({ request: null, count: 0 })
  const [retryTick, setRetryTick] = useState(0)
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // A new request, or leaving the screen, drops a retry still waiting.
  useEffect(() => () => clearTimeout(waiting.current), [request])
  const retryLater = useCallback((retry: () => void) => {
    waiting.current = setTimeout(retry, UNREACHABLE_RETRY_MS)
  }, [])

  useEffect(() => {
    const paneKey = request?.value
    if (!request || applied.current === request) {
      return
    }
    if (!paneKey || !terminalsLoaded) {
      return
    }
    const tab = notificationPaneTab(sessionTabs, paneKey)
    if (
      openNativeSession &&
      connState !== undefined &&
      connState !== 'connected' &&
      (tab?.type === 'agent-session' || structuredSessionIdFromNotificationPane(paneKey))
    ) {
      return
    }
    const tries = retries.current.request === request ? retries.current.count : 0
    const options = { retriesUnreachable: tries < STALE_OPEN_RETRIES }
    // An open a reconnect dropped is asked again (a phone pick in between makes it `superseded`).
    const retryIfStale = (outcome: MobileStructuredSessionOpenOutcome) => {
      if ((outcome !== 'stale' && outcome !== 'unreachable') || applied.current !== request) {
        return
      }
      if (tries < STALE_OPEN_RETRIES) {
        retries.current = { request, count: tries + 1 }
        const again = () => {
          if (applied.current === request) {
            applied.current = null
            setRetryTick((tick) => tick + 1)
          }
        }
        const selected = selectedSessionTabIdRef?.current
        const pending = pendingSelectionRef?.current
        if (outcome === 'stale') {
          again()
        } else {
          retryLater(() => {
            if (
              selectedSessionTabIdRef?.current === selected &&
              // A host snapshot clearing the pick to null is not the phone choosing.
              (pendingSelectionRef?.current === pending || pendingSelectionRef?.current === null)
            ) {
              again()
            }
          })
        }
      }
    }
    // A pre-reconnect inventory can predate the pane named by the push.
    if (tab) {
      applied.current = request
      if (tab.type === 'agent-session' && !tab.isActive && openNativeSession && worktreeId) {
        void openNativeSession(
          { kind: 'notification', sessionId: tab.sessionId, worktreeId, agent: tab.agent },
          options
        ).then(retryIfStale)
      } else {
        switchSessionTab(tab)
      }
    } else if (openNativeSession && worktreeId) {
      const sessionId = structuredSessionIdFromNotificationPane(paneKey)
      if (sessionId) {
        applied.current = request
        void openNativeSession({ kind: 'notification', sessionId, worktreeId }, options).then(
          retryIfStale
        )
      }
    }
  }, [
    request,
    retryTick,
    connState,
    sessionTabs,
    switchSessionTab,
    terminalsLoaded,
    worktreeId,
    openNativeSession,
    selectedSessionTabIdRef,
    pendingSelectionRef,
    retryLater
  ])
}
