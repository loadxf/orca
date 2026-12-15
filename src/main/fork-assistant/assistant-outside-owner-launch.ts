import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { AgentJournalSubmission } from '../../shared/agent-session/journal/agent-session-journal-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import { BoundedMap } from '../../shared/collections/bounded-map'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { recordedAssistantChatKind } from './assistant-chat-kind'
import { assistantBotId } from './assistant-mark'
import { isReviewRun } from './assistant-review-queue'
import { assistantChatTaintTime } from './assistant-always-allow'

/** Windows Codex has a dedicated app-server. ACP also has to confirm an actual Antigravity spawn. */
export function hasAssistantProviderFence(provider: string | undefined): boolean {
  return (
    provider === 'claude' ||
    provider === 'antigravity' ||
    (process.platform === 'win32' && provider === 'codex')
  )
}

export function isolatesAssistantProvider(record: AgentSessionRecord): boolean {
  return (
    record.location.executionHostId === LOCAL_EXECUTION_HOST_ID &&
    !record.location.wslDistro &&
    hasAssistantProviderFence(record.provider)
  )
}

type OutsideOwnerLaunch = {
  operationId: string
  fingerprint: string
  fence: number
  spawnToken: string
  taintAt: number
  replyContext: string | null
}

const outsideOwnerLaunches = new BoundedMap<string, OutsideOwnerLaunch>({ maxEntries: 1024 })
const outsideOwnerInputs = new BoundedMap<string, true>({ maxEntries: 4096 })

export function isolatesOutsideAssistantContext(record: AgentSessionRecord): boolean {
  if (
    !isolatesAssistantProvider(record) ||
    recordedAssistantChatKind(record.sessionId) !== 'outside' ||
    isReviewRun(record.sessionId)
  ) {
    return false
  }
  const bot = forkBotOfSession(record.sessionId)
  return !!bot && !bot.agent && bot.botId === assistantBotId()
}

export function hasRestrictedOutsideProviderContext(record: AgentSessionRecord): boolean {
  return /^outside-reply:\d+$/.test(record.providerContextBoundary?.operationId ?? '')
}

export function outsideOwnerLaunch(record: AgentSessionRecord): OutsideOwnerLaunch | undefined {
  const launch = outsideOwnerLaunches.get(record.sessionId)
  const { lease } = record
  return launch?.fence === lease.runtimeFence &&
    launch.spawnToken === (lease.ownerProcess?.spawnToken ?? lease.reservedSpawnToken)
    ? launch
    : undefined
}

export function bindOutsideAssistantLaunch(
  record: AgentSessionRecord,
  input?: { submission: AgentJournalSubmission; replyContext: string | null; taintAt: number }
): void {
  outsideOwnerLaunches.delete(record.sessionId)
  if (input && record.lease.reservedSpawnToken) {
    outsideOwnerLaunches.set(record.sessionId, {
      operationId: input.submission.clientMessageId,
      fingerprint: input.submission.payloadFingerprint,
      fence: record.lease.runtimeFence,
      spawnToken: record.lease.reservedSpawnToken,
      taintAt: input.taintAt,
      replyContext: input.replyContext
    })
  }
}

export function outsideAssistantLaunchMode(
  record: AgentSessionRecord,
  submission: AgentJournalSubmission,
  owner: boolean
): 'restricted' | 'owner' | 'replace' | 'unproved' | undefined {
  if (!isolatesOutsideAssistantContext(record)) {
    return undefined
  }
  const launch = outsideOwnerLaunch(record)
  if (!launch) {
    if (
      record.providerContextBoundary?.operationId === `outside-owner:${record.lease.runtimeFence}`
    ) {
      return 'replace'
    }
    return owner ? 'replace' : 'restricted'
  }
  if (submission.clientMessageId !== launch.operationId) {
    return 'replace'
  }
  return owner &&
    launch.fingerprint === submission.payloadFingerprint &&
    launch.taintAt === assistantChatTaintTime(record.sessionId) &&
    record.lease.claimStatus === 'live' &&
    forkCallerTokens.provesProviderLaunch(record.sessionId, launch.fence, launch.spawnToken)
    ? 'owner'
    : 'unproved'
}

export function noteOutsideAssistantOwnerInput(sessionId: string, itemId: string): void {
  outsideOwnerInputs.set(`${sessionId}:${itemId}`, true)
}

export function wasOutsideAssistantOwnerInput(sessionId: string, itemId: string): boolean {
  return outsideOwnerInputs.has(`${sessionId}:${itemId}`)
}
