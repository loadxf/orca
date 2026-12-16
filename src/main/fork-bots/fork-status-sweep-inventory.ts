// Sweep inventory enumeration, deduplication, and unavailable-scope accounting.
import type { AgentSessionConversationView } from '../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import {
  STATUS_SWEEP_CHAT_KINDS,
  type ForkStatusSweepCallerSummary,
  type ForkStatusSweepChatBase,
  type ForkStatusSweepChatKind,
  type ForkStatusSweepPreviewInput,
  type ForkStatusSweepPreviewInventory,
  type ForkStatusSweepUnavailableScope
} from '../../shared/fork-bots/fork-status-sweep'
import { clearedInto } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { createStructuredSessionReachContext } from '../runtime/orchestration/mailbox/routing/structured-session-mail-address'
import type { FinishReviewHost } from './fork-finish-chat'
import {
  buildRootResolver,
  type RemoteHostScopeListing,
  type StatusSweepDeps
} from './fork-status-sweep-deps'
import {
  classifyChatRecord,
  evaluateRecordEligibility,
  recordLastActiveAt,
  type EvaluatedCandidate
} from './fork-status-sweep-eligibility'

export type InventoryPassResult = {
  candidates: EvaluatedCandidate[]
  duplicatesCollapsed: number
  unavailableScopes: ForkStatusSweepUnavailableScope[]
}

export async function buildSweepInventory(args: {
  caller: ForkStatusSweepCallerSummary
  input: ForkStatusSweepPreviewInput
  cutoffMs: number
  now: number
  host: FinishReviewHost | null
  deps: StatusSweepDeps
}): Promise<InventoryPassResult> {
  const { caller, input, cutoffMs, now, host, deps } = args
  const unavailableScopes: ForkStatusSweepUnavailableScope[] = []
  const allowedKinds = new Set<ForkStatusSweepChatKind>(input.kinds ?? STATUS_SWEEP_CHAT_KINDS)

  for (const kind of STATUS_SWEEP_CHAT_KINDS) {
    if (!allowedKinds.has(kind)) {
      unavailableScopes.push({
        scope: `chat_kind:${kind}`,
        code: 'scope_filtered_by_kind',
        reason: `Excluded ${kind} chats per requested kind filter.`
      })
    }
  }

  let remoteScope: RemoteHostScopeListing
  try {
    remoteScope = await deps.listRemoteHosts()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    remoteScope = { hosts: [], unavailableReason: message }
  }
  const appendRemoteHostScopes = () => {
    if (remoteScope.hosts.length > 0) {
      unavailableScopes.push({
        scope: 'remote_hosts',
        code: 'remote_hosts_not_enumerated',
        reason: `This sweep enumerates only the local host session store; ${remoteScope.hosts.length} configured remote/paired host(s) were not queried (${remoteScope.hosts.map((entry) => `${entry.label} [${entry.hostId}]`).join(', ')}).`
      })
    }
    if (remoteScope.unavailableReason) {
      unavailableScopes.push({
        scope: 'remote_hosts',
        code: 'remote_host_inventory_unavailable',
        reason: `This sweep enumerates only the local host session store; configured remote/paired hosts could not be enumerated (${remoteScope.unavailableReason}).`
      })
    }
  }

  const records = deps.sessionRecords()
  if (!records) {
    unavailableScopes.push({
      scope: 'local_structured_sessions',
      code: 'session_store_unavailable',
      reason: 'Structured agent session record store is unavailable on this host.'
    })
    appendRemoteHostScopes()
    return { candidates: [], duplicatesCollapsed: 0, unavailableScopes }
  }
  if (!host) {
    unavailableScopes.push({
      scope: 'structured_session_host',
      code: 'session_host_unavailable',
      reason:
        'Structured agent session host is not installed; live activity and dispatch checks cannot run.'
    })
  }

  const bots = deps.bots()
  const rootOf = buildRootResolver(records)
  const reachContext = createStructuredSessionReachContext(records, deps.orchestrationDb())
  const allRecords = records.listRecords()

  // Deduplicate records by canonical lineage root, skipping superseded `/clear` ancestors.
  const canonicalRecords = new Map<string, AgentSessionConversationView>()
  let duplicatesCollapsed = 0
  for (const record of allRecords) {
    if (clearedInto(record) !== null) {
      continue
    }
    const chatId = rootOf(record.sessionId)
    const existing = canonicalRecords.get(chatId)
    if (!existing) {
      canonicalRecords.set(chatId, record)
      continue
    }
    duplicatesCollapsed += 1
    const existingAt = recordLastActiveAt(existing) ?? 0
    const nextAt = recordLastActiveAt(record) ?? 0
    if (nextAt > existingAt || (nextAt === existingAt && record.sessionId > existing.sessionId)) {
      canonicalRecords.set(chatId, record)
    }
  }

  const byAnyId = new Map<string, { chatId: string; record: AgentSessionConversationView }>()
  for (const [chatId, record] of canonicalRecords.entries()) {
    byAnyId.set(chatId, { chatId, record })
    byAnyId.set(record.sessionId, { chatId, record })
  }
  for (const record of allRecords) {
    const chatId = rootOf(record.sessionId)
    const canonical = canonicalRecords.get(chatId)
    if (canonical && !byAnyId.has(record.sessionId)) {
      byAnyId.set(record.sessionId, { chatId, record: canonical })
    }
  }

  const candidates: EvaluatedCandidate[] = []
  let sawOtherHost = false

  if (input.sessionIds && input.sessionIds.length > 0) {
    unavailableScopes.push({
      scope: 'unlisted_host_chats',
      code: 'scope_filtered_by_session_ids',
      reason: `Restricted sweep to ${input.sessionIds.length} explicitly requested session target(s).`
    })
    const seenChatIds = new Set<string>()
    for (const requestedId of input.sessionIds) {
      const resolved = byAnyId.get(requestedId) ?? byAnyId.get(rootOf(requestedId))
      if (!resolved) {
        candidates.push({
          base: {
            chatId: requestedId,
            sessionId: requestedId,
            chatKind: 'agent',
            title: requestedId,
            botId: null,
            botName: null,
            isHomeChat: false,
            workspaceId: null,
            worktreeId: null,
            provider: null,
            lastActiveAt: null,
            dormantMs: null,
            requestedId
          },
          record: null,
          eligible: false,
          skipReason: 'closed_or_unreachable',
          reason: `Requested session ${requestedId} was not found in the local session store.`
        })
        continue
      }
      const base: ForkStatusSweepChatBase = {
        ...classifyChatRecord(resolved.record, resolved.chatId, bots, rootOf, now),
        requestedId
      }
      if (seenChatIds.has(resolved.chatId)) {
        duplicatesCollapsed += 1
        candidates.push({
          base,
          record: resolved.record,
          eligible: false,
          skipReason: 'duplicate_target',
          reason: `Duplicate target resolving to canonical chat ${resolved.chatId}.`
        })
        continue
      }
      seenChatIds.add(resolved.chatId)
      const evaluated = await evaluateRecordEligibility({
        record: resolved.record,
        chatId: resolved.chatId,
        base,
        caller,
        allowedKinds,
        cutoffMs,
        now,
        host,
        records,
        reachContext,
        deps
      })
      if (evaluated.skipReason === 'other_host') {
        sawOtherHost = true
      }
      candidates.push(evaluated)
    }
  } else {
    const ordered = [...canonicalRecords.entries()].sort(([aId, aRec], [bId, bRec]) => {
      const aAt = recordLastActiveAt(aRec) ?? Number.MAX_SAFE_INTEGER
      const bAt = recordLastActiveAt(bRec) ?? Number.MAX_SAFE_INTEGER
      return aAt - bAt || (aId < bId ? -1 : aId > bId ? 1 : 0)
    })
    for (const [chatId, record] of ordered) {
      const base = classifyChatRecord(record, chatId, bots, rootOf, now)
      const evaluated = await evaluateRecordEligibility({
        record,
        chatId,
        base,
        caller,
        allowedKinds,
        cutoffMs,
        now,
        host,
        records,
        reachContext,
        deps
      })
      if (evaluated.skipReason === 'other_host') {
        sawOtherHost = true
      }
      candidates.push(evaluated)
    }
  }

  if (sawOtherHost) {
    unavailableScopes.push({
      scope: 'remote_execution_hosts',
      code: 'other_host_chats_excluded',
      reason: 'One or more chats belong to remote execution hosts and cannot be swept locally.'
    })
  }
  appendRemoteHostScopes()

  return { candidates, duplicatesCollapsed, unavailableScopes }
}

export function summarizeInventory(
  candidates: readonly EvaluatedCandidate[],
  duplicatesCollapsed: number
): ForkStatusSweepPreviewInventory {
  let botChatsSeen = 0
  let agentChatsSeen = 0
  let eligible = 0
  let eligibleBotChats = 0
  let eligibleAgentChats = 0
  let skipped = 0
  for (const item of candidates) {
    if (item.base.chatKind === 'bot') {
      botChatsSeen += 1
    } else {
      agentChatsSeen += 1
    }
    if (item.eligible) {
      eligible += 1
      if (item.base.chatKind === 'bot') {
        eligibleBotChats += 1
      } else {
        eligibleAgentChats += 1
      }
    } else {
      skipped += 1
    }
  }
  return {
    totalSeen: candidates.length,
    botChatsSeen,
    agentChatsSeen,
    eligible,
    eligibleBotChats,
    eligibleAgentChats,
    skipped,
    duplicatesCollapsed
  }
}
