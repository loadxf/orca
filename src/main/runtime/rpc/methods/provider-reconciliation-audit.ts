import { createHash } from 'node:crypto'
import { isOrcaSessionId } from '../../../../shared/agent-session/identity/orca-session-address'
import {
  ProviderAccountIdentifier,
  type ProviderAccountReconciliation
} from '../../../../shared/fork-assistant/provider-account-reconciliation'
import type { ProviderCheckOutcome } from '../../../../shared/rpc-contract/provider-check-params'
import type { OrcaRuntimeService } from '../../orca-runtime'
import type { ProviderAccountObservation } from '../../provider-browser-check'
import { queueProviderNotice, recoverProviderNotices } from './provider-reconciliation-notices'

type ReconciliationScope = {
  source?: string
  provider?: string
  intendedAccount?: string
  addAccess?: { workspace?: string }
}

export function reconciliationTarget(
  method: string,
  args: ReconciliationScope
): Pick<ProviderAccountReconciliation, 'provider' | 'intended' | 'installationTarget'> | undefined {
  const intended = args.intendedAccount
  switch (method) {
    case 'bots.connect.start':
      if (args.source === 'github' || args.source === 'linear' || args.source === 'slack') {
        return {
          provider: args.source,
          intended,
          ...(args.addAccess ? { installationTarget: 'unverified' } : {})
        }
      }
      return undefined
    case 'bots.slack.setUpApp':
      return { provider: 'slack-app', intended }
    case 'bots.composio.connect':
    case 'bots.composio.setup':
    case 'bots.composio.startSetup':
      return { provider: 'composio', intended }
    case 'accounts.localEnroll':
      return args.provider === 'antigravity' ||
        args.provider === 'opencode' ||
        args.provider === 'devin'
        ? { provider: args.provider, intended }
        : undefined
    default:
      return undefined
  }
}

export function providerReconciliationAudit(
  runtime: OrcaRuntimeService,
  flowId: string,
  target: NonNullable<ReturnType<typeof reconciliationTarget>>,
  originSessionId: string | undefined,
  save: (
    result: 'succeeded' | 'failed' | 'pending',
    outcome?: ProviderCheckOutcome,
    reconciliation?: ProviderAccountReconciliation
  ) => Promise<void>
) {
  if (originSessionId) {
    runtime.getOrchestrationDb()
  }
  let observation: ProviderAccountObservation = { credential: 'not_attempted' }
  let observedAt: number | undefined
  let readAtCutoff: (() => Promise<ProviderAccountObservation | undefined>) | undefined
  const checkAtCutoff = (read: () => Promise<ProviderAccountObservation | undefined>) => {
    readAtCutoff = read
  }
  const providerStarted = () => {
    if (observation.credential === 'not_attempted') {
      observation = { credential: 'unknown' }
    }
  }
  const observe = (evidence: ProviderAccountObservation) => {
    observation = {
      credential: evidence.credential,
      actual: ProviderAccountIdentifier.safeParse(evidence.actual).data,
      connectionId: ProviderAccountIdentifier.safeParse(evidence.connectionId).data
    }
    observedAt = Date.now()
  }

  async function record(
    phase: ProviderAccountReconciliation['phase'],
    result: 'succeeded' | 'failed' | 'pending',
    outcome?: ProviderCheckOutcome
  ) {
    const cutoff = phase === 'revoked' || phase === 'expired'
    const previous = observation.credential
    const current = cutoff ? await readAtCutoff?.().catch(() => undefined) : undefined
    if (current) {
      observe(current)
    }
    const account =
      observation.actual === undefined
        ? 'unverified'
        : target.intended === undefined
          ? 'verified'
          : target.intended === observation.actual
            ? 'matched'
            : 'mismatch'
    const entry = {
      ...target,
      ...observation,
      intended: target.intended
        ? `sha256:${createHash('sha256').update(target.intended).digest('hex')}`
        : undefined,
      flowId,
      account,
      phase,
      observedAt,
      noticeSessionId:
        originSessionId &&
        isOrcaSessionId(originSessionId) &&
        phase !== 'started' &&
        observation.credential !== 'not_attempted' &&
        (account === 'unverified' || account === 'mismatch' || target.installationTarget)
          ? originSessionId
          : undefined,
      ...(cutoff && !current && previous !== 'not_attempted' && previous !== 'unknown'
        ? { credential: 'unknown' as const, lastKnownCredential: previous }
        : {})
    } satisfies ProviderAccountReconciliation
    queueProviderNotice(entry)
    await save(
      result,
      outcome === 'verified' && account === 'unverified' ? 'returned' : outcome,
      entry
    )
    recoverProviderNotices(runtime)
  }
  return { providerStarted, observe, record, checkAtCutoff }
}
