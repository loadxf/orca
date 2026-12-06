import type {
  RuntimeMobileSessionTabsResult,
  RuntimeMobileSessionTabsSnapshot
} from '../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import type { OrchestrationDb } from '../../orchestration/db/orchestration-db'
import { readStructuredWorkerIdentityForSession } from '../../orchestration/terminal-authority/structured-sessions/structured-worker-identity-read'
import { readAgentSessionRecordStore } from '../../orchestration/addressing/session-lineage/structured-session-lineage'
import {
  isBotBackgroundRun,
  type BotBackgroundRuns
} from '../../../bots/bot-background-run-records'
import { projectTabsWithBotHomePins } from './bot-home-pinned-projection'
import { botHomeSessionId } from '../../session-tabs/chat/bot-home-snapshot'
import type { RuntimeMobileSessionProjectionHost } from './runtime-mobile-session-projection-contract'

/** A bot's background runs (Look around, Tidy-up, reviews) are never chats, so no client lists one. */
export function withoutBackgroundRunTabs(
  snapshot: RuntimeMobileSessionTabsSnapshot,
  backgroundRun: (sessionId: string) => boolean
): RuntimeMobileSessionTabsSnapshot {
  const tabs = snapshot.tabs.filter(
    (tab) => tab.type !== 'agent-session' || !backgroundRun(tab.sessionId)
  )
  return tabs.length === snapshot.tabs.length ? snapshot : { ...snapshot, tabs }
}

/** Marks each chat that runs as an orchestration worker, and a bot's Home on its page, so phones
 *  tell a workspace's main chat apart. */
export function withChatRoleMarks(
  result: RuntimeMobileSessionTabsResult,
  isWorkerChat: (sessionId: string) => boolean,
  homeSessionId: string | null
): RuntimeMobileSessionTabsResult {
  let changed = false
  const tabs = result.tabs.map((tab) => {
    if (tab.type !== 'agent-session') {
      return tab
    }
    const worker = tab.worker === true || isWorkerChat(tab.sessionId)
    const botHome = tab.sessionId === homeSessionId
    if (worker === (tab.worker === true) && botHome === (tab.botHome === true)) {
      return tab
    }
    changed = true
    const { worker: _worker, botHome: _botHome, ...rest } = tab
    return {
      ...rest,
      ...(worker ? { worker: true as const } : {}),
      ...(botHome ? { botHome: true as const } : {})
    }
  })
  return changed ? { ...result, tabs } : result
}

/** The client payload with each chat's role: background runs dropped, workers marked, a bot's Home pinned. */
export function projectTabsWithChatRoles(
  store: Parameters<typeof projectTabsWithBotHomePins>[0],
  snapshot: RuntimeMobileSessionTabsSnapshot,
  host: RuntimeMobileSessionProjectionHost,
  existingOrchestrationDb: () => OrchestrationDb | null,
  backgroundRuns: BotBackgroundRuns
): RuntimeMobileSessionTabsResult {
  // The runtime's own run store, there before any chat host, and the bot pages' whole rule: a run an
  // older Orca started is known by its name and opening prompt, read when the chat store is up.
  const records = readAgentSessionRecordStore()
  const shown = withoutBackgroundRunTabs(snapshot, (sessionId) =>
    isBotBackgroundRun(backgroundRuns, records?.getRecord(sessionId) ?? { sessionId })
  )
  // Only a database already there, read once: a tab list must not create one.
  let db: OrchestrationDb | null | undefined
  const result = projectTabsWithBotHomePins(store, shown, host)
  const homeSessionId = botHomeSessionId(store, snapshot.worktree)
  return withChatRoleMarks(
    result,
    (sessionId) => {
      // The worker record is durable, so a finished or restarted worker stays marked; read-only, as polled.
      try {
        db = db === undefined ? existingOrchestrationDb() : db
        return readStructuredWorkerIdentityForSession(sessionId, db) !== null
      } catch {
        return false
      }
    },
    homeSessionId
  )
}
