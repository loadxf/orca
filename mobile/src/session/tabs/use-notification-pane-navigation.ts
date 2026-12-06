import { structuredSessionIdFromNotificationPane } from '../../../../src/shared/agent-session/view/structured-session-notification-pane'
import type { StructuredSessionOpenSource } from '../../../../src/shared/agent-session/view/open-structured-agent-session'
import { useEffect, useRef, useState } from 'react'
import { useSessionRouteRequest } from '../use-session-route-request'
import type { MobileSessionTab } from './mobile-session-tabs'
import { notificationPaneTab } from './notification-pane-tab'
import type { MobileStructuredSessionOpenOutcome } from '../use-mobile-structured-session-opening'

// A reconnect can drop a request's open more than once while the session settles; past this it stays put.
const STALE_OPEN_RETRIES = 3

// The document at / receives pane requests through shell init, except the opening tap of a session reached by an in-page hop.
// Erase every arrival to repair lost clears, but switch once per value so replay cannot undo a later tab pick.
// Retain the request until terminal inventory arrives.
export function useNotificationPaneNavigation({
  sessionTabs,
  terminalsLoaded,
  connState,
  switchSessionTab,
  worktreeId,
  openNativeSession
}: {
  sessionTabs: MobileSessionTab[]
  terminalsLoaded: boolean
  connState?: string
  switchSessionTab: (tab: MobileSessionTab) => void
  worktreeId?: string
  openNativeSession?: (
    source: StructuredSessionOpenSource
  ) => Promise<MobileStructuredSessionOpenOutcome>
}) {
  const request = useSessionRouteRequest('paneKey')
  const applied = useRef<typeof request>(null)
  const retries = useRef<{ request: typeof request; count: number }>({ request: null, count: 0 })
  const [retryTick, setRetryTick] = useState(0)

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
    // An open a reconnect dropped is asked again (a phone pick in between makes it `superseded`).
    const retryIfStale = (outcome: MobileStructuredSessionOpenOutcome) => {
      if (outcome !== 'stale' || applied.current !== request) {
        return
      }
      const tries = retries.current.request === request ? retries.current.count : 0
      if (tries < STALE_OPEN_RETRIES) {
        retries.current = { request, count: tries + 1 }
        applied.current = null
        setRetryTick((tick) => tick + 1)
      }
    }
    // A pre-reconnect inventory can predate the pane named by the push.
    if (tab) {
      applied.current = request
      if (tab.type === 'agent-session' && openNativeSession && worktreeId) {
        void openNativeSession({
          kind: 'notification',
          sessionId: tab.sessionId,
          worktreeId,
          agent: tab.agent
        }).then(retryIfStale)
      } else {
        switchSessionTab(tab)
      }
    } else if (openNativeSession && worktreeId) {
      const sessionId = structuredSessionIdFromNotificationPane(paneKey)
      if (sessionId) {
        applied.current = request
        void openNativeSession({ kind: 'notification', sessionId, worktreeId }).then(retryIfStale)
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
    openNativeSession
  ])
}
