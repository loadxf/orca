// Coordinator Run obligation checks for Get Status sweeps and archived-chat mailbox redrive.
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { RunRow } from '../runtime/orchestration/db/orchestration-records'

export type CoordinatorRunSnapshotEntry = {
  consumerGeneration: number
  updatedAt: string
}

export type CoordinatorRunSnapshot = ReadonlyMap<string, CoordinatorRunSnapshotEntry>

const ACTIVE_DISPATCH_STATUSES_SQL = "('pending', 'dispatched')"
const LIVE_WORKER_STATES_SQL = "('starting', 'ready', 'start_unknown', 'stopping', 'stop_unknown')"
const TERMINAL_REMOTE_STATES_SQL = "('succeeded', 'failed', 'stopped', 'abandoned')"
const UNFINISHED_TASK_STATUSES_SQL = "('pending', 'ready', 'dispatched', 'blocked')"

function chatIdentityParts(chatId: string, sessionId: string) {
  const sessionIds = chatId === sessionId ? [sessionId] : [chatId, sessionId]
  return {
    sessionIds,
    paneKeys: sessionIds.map(chatPaneKey),
    addresses: sessionIds.filter(isOrcaSessionId).map(formatOrcaSessionAddress)
  }
}

/** Every non-legacy Run currently bound to this chat (matching canonical root or live successor). */
export function boundCoordinatorRunsForChat(
  db: OrchestrationDb,
  chatId: string,
  sessionId: string
): RunRow[] {
  const { sessionIds } = chatIdentityParts(chatId, sessionId)
  const byId = new Map<string, RunRow>()
  for (const id of sessionIds) {
    const runs = db.runsBoundToCoordinator({
      orcaSessionId: isOrcaSessionId(id) ? id : null,
      paneKey: chatPaneKey(id),
      terminalHandle: null
    })
    for (const run of runs) {
      if (!byId.has(run.id)) {
        byId.set(run.id, run)
      }
    }
  }
  return [...byId.values()]
}

/** Captures the chat's bound Runs before review so concurrent bindings or updates are detected. */
export function snapshotCoordinatorRunsForChat(
  db: OrchestrationDb | null,
  chatId: string,
  sessionId: string
): CoordinatorRunSnapshot {
  const snapshot = new Map<string, CoordinatorRunSnapshotEntry>()
  if (!db) {
    return snapshot
  }
  for (const run of boundCoordinatorRunsForChat(db, chatId, sessionId)) {
    snapshot.set(run.id, {
      consumerGeneration: run.consumer_generation,
      updatedAt: run.updated_at
    })
  }
  return snapshot
}

function hasReservedPlacementCreatedByChat(
  db: OrchestrationDb,
  sessionIds: readonly string[],
  paneKeys: readonly string[]
): boolean {
  return (
    db.db
      .prepare(
        `SELECT 1 FROM remote_placements
         WHERE state = 'reserved'
           AND (creator_orca_session_id IN (SELECT value FROM json_each(?1))
             OR creator_pane_key IN (SELECT value FROM json_each(?2)))
         LIMIT 1`
      )
      .get(JSON.stringify(sessionIds), JSON.stringify(paneKeys)) !== undefined
  )
}

function activeLegacyCoordinatorRunId(
  db: OrchestrationDb,
  addresses: readonly string[]
): string | null {
  if (addresses.length === 0) {
    return null
  }
  const row = db.db
    .prepare(
      `SELECT id FROM coordinator_runs
       WHERE status = 'running' AND coordinator_handle IN (SELECT value FROM json_each(?1))
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(JSON.stringify(addresses))
  return row && typeof row.id === 'string' ? row.id : null
}

function hasActiveWorkersInRun(db: OrchestrationDb, runId: string): boolean {
  return (
    db.db
      .prepare(
        `SELECT 1 WHERE
           EXISTS (SELECT 1 FROM dispatch_contexts WHERE run_id = ?1 AND status IN ${ACTIVE_DISPATCH_STATUSES_SQL})
           OR EXISTS (SELECT 1 FROM dispatch_contexts d JOIN worker_dispatches w ON w.dispatch_id = d.id
             WHERE d.run_id = ?1 AND w.state IN ${LIVE_WORKER_STATES_SQL})
           OR EXISTS (SELECT 1 FROM remote_dispatches rd LEFT JOIN remote_run_links rl ON rl.conversation_id = rd.conversation_id
             WHERE rd.run_id = ?1 AND rd.status IN ${ACTIVE_DISPATCH_STATUSES_SQL} AND rd.task_settled_here <> 2
               AND (rd.worker_state IS NULL OR rd.worker_state NOT IN ${TERMINAL_REMOTE_STATES_SQL})
               AND (rl.state IS NULL OR rl.state <> 'closed'))
           OR EXISTS (SELECT 1 FROM remote_placements WHERE run_id = ?1 AND state = 'reserved')`
      )
      .get(runId) !== undefined
  )
}

function hasUnreadRunMail(
  db: OrchestrationDb,
  runId: string,
  addresses: readonly string[]
): boolean {
  const runMailbox = `run:${runId}`
  if (
    db.hasUnreadMessages(runMailbox) ||
    db.hasOutstandingRunDelivery(runId) ||
    db.hasStructuredMailSend(runMailbox)
  ) {
    return true
  }
  if (addresses.length === 0) {
    return false
  }
  return (
    db.db
      .prepare(
        `SELECT 1 FROM messages
         WHERE run_id = ?1 AND read = 0 AND delivery_contract = 'current_delivery'
           AND to_handle IN (SELECT value FROM json_each(?2))
         LIMIT 1`
      )
      .get(runId, JSON.stringify(addresses)) !== undefined
  )
}

function hasPendingAsksOrGatesInRun(db: OrchestrationDb, runId: string): boolean {
  return (
    db.db
      .prepare(
        `SELECT 1 WHERE
           EXISTS (SELECT 1 FROM question_threads WHERE run_id = ?1 AND status = 'pending')
           OR EXISTS (SELECT 1 FROM remote_owned_questions WHERE run_id = ?1 AND ended IS NULL)
           OR EXISTS (SELECT 1 FROM remote_questions rq JOIN dispatch_contexts d ON d.id = rq.dispatch_id
             WHERE d.run_id = ?1 AND rq.status = 'pending')
           OR EXISTS (SELECT 1 FROM decision_gates WHERE run_id = ?1 AND status = 'pending')`
      )
      .get(runId) !== undefined
  )
}

function continuingRunReason(db: OrchestrationDb, runId: string): string | null {
  const hasUnfinishedTask =
    db.db
      .prepare(
        `SELECT 1 FROM tasks
         WHERE run_id = ?1 AND status IN ${UNFINISHED_TASK_STATUSES_SQL}
         LIMIT 1`
      )
      .get(runId) !== undefined
  if (hasUnfinishedTask) {
    return `Bound coordinator Run ${runId} still has unfinished, pending, or blocked task(s).`
  }

  const hasAnyTask =
    db.db.prepare('SELECT 1 FROM tasks WHERE run_id = ?1 LIMIT 1').get(runId) !== undefined
  if (!hasAnyTask) {
    return `Bound coordinator Run ${runId} is still open and awaiting tasks or coordination.`
  }

  const hasResidualObligation =
    db.db
      .prepare(
        `SELECT 1 WHERE
           EXISTS (
             SELECT 1 FROM dispatch_contexts
             WHERE run_id = ?1 AND follow_up_mail_at IS NOT NULL
           )
           OR EXISTS (
             SELECT 1 FROM dispatch_contexts d
             JOIN worker_terminal_resources r ON r.owner_dispatch_id = d.id
             WHERE d.run_id = ?1
               AND ((r.ownership_state IN ('owned', 'transferred') AND r.release_state <> 'released')
                 OR r.auto_release_at IS NOT NULL)
           )
           OR EXISTS (
             SELECT 1 FROM remote_run_links
             WHERE run_id = ?1 AND state = 'open'
           )
           OR EXISTS (
             SELECT 1 FROM dispatch_contexts d
             JOIN federation_relay_items i ON i.dispatch_id = d.id
             WHERE d.run_id = ?1 AND i.acked_at IS NULL
           )`
      )
      .get(runId) !== undefined
  if (hasResidualObligation) {
    return `Bound coordinator Run ${runId} still has pending follow-up mail, unreleased worker terminal(s), or open remote link(s).`
  }

  return null
}

/** Returns a clear human-readable reason when a chat has active or continuing coordinator Run obligations. */
export function coordinatorRunBlockReasonForChat(
  db: OrchestrationDb | null,
  chatId: string,
  sessionId: string,
  baseline?: CoordinatorRunSnapshot | null
): string | null {
  if (!db) {
    return null
  }
  const { sessionIds, paneKeys, addresses } = chatIdentityParts(chatId, sessionId)

  const legacyRunId = activeLegacyCoordinatorRunId(db, addresses)
  if (legacyRunId) {
    return `Chat is coordinating active coordinator run ${legacyRunId}.`
  }

  if (hasReservedPlacementCreatedByChat(db, sessionIds, paneKeys)) {
    return 'Chat has a reserved remote worker placement in flight.'
  }

  const boundRuns = boundCoordinatorRunsForChat(db, chatId, sessionId)
  for (const run of boundRuns) {
    if (hasActiveWorkersInRun(db, run.id)) {
      return `Bound coordinator Run ${run.id} still has active worker(s).`
    }
    if (hasUnreadRunMail(db, run.id, addresses)) {
      return `Bound coordinator Run ${run.id} has unread report(s) or mail waiting for this coordinator.`
    }
    if (hasPendingAsksOrGatesInRun(db, run.id)) {
      return `Bound coordinator Run ${run.id} has pending worker ask(s) or decision gate(s).`
    }
    const continuing = continuingRunReason(db, run.id)
    if (continuing) {
      return continuing
    }
    if (baseline) {
      const prior = baseline.get(run.id)
      if (
        !prior ||
        prior.consumerGeneration !== run.consumer_generation ||
        prior.updatedAt !== run.updated_at
      ) {
        return `Coordinator Run ${run.id} was bound or updated concurrently.`
      }
    }
  }

  return null
}

/** Mailboxes that resolve to an archived chat and should be redriven so pending mail settles cleanly. */
export function archivedChatRedriveMailboxes(
  db: OrchestrationDb | null,
  chatId: string,
  sessionId: string
): string[] {
  const { sessionIds, addresses } = chatIdentityParts(chatId, sessionId)
  const mailboxes = new Set<string>(addresses)
  if (!db) {
    return [...mailboxes]
  }
  for (const run of boundCoordinatorRunsForChat(db, chatId, sessionId)) {
    mailboxes.add(`run:${run.id}`)
  }
  for (const id of sessionIds) {
    if (!isOrcaSessionId(id)) {
      continue
    }
    const address = formatOrcaSessionAddress(id)
    const active = db.findActiveDispatchForAssignee?.(address, chatPaneKey(id))
    if (active) {
      mailboxes.add(`dispatch:${active.id}`)
    }
  }
  return [...mailboxes]
}
