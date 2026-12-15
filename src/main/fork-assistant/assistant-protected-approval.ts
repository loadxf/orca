import { randomUUID } from 'node:crypto'
import type { z } from 'zod'
import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import type { WillyAuditEntry } from '../../shared/fork-assistant/willy-delegation-scope'
import type { ForkStore } from '../fork-store/fork-store'
import {
  ASK_CHECK_OUTCOME,
  ASK_NOT_SAVED,
  finishAsk,
  saveClaimedAskOutcome
} from './assistant-ask-store'
import { WILLY_ACTION_AUDIT } from './willy-grant-lifecycle-audit'

type AuditEntry = z.output<typeof WillyAuditEntry>

export async function runProtectedApproval(
  store: ForkStore,
  ask: AssistantAsk,
  event: Omit<AuditEntry, 'result'>,
  messages: { applied: string; stale: string },
  apply: () => Promise<boolean>
): Promise<string> {
  const id = randomUUID()
  const audit = (result: AuditEntry['result']) =>
    store.write(WILLY_ACTION_AUDIT, id, { ...event, result })
  audit('started')
  try {
    await store.flush()
  } catch {
    audit('failed')
    finishAsk(ask.id, 'waiting', ASK_NOT_SAVED, store, false)
    return ASK_NOT_SAVED
  }

  let applied = await apply().catch(() => undefined)
  audit(applied === undefined ? 'pending' : applied ? 'succeeded' : 'failed')
  try {
    // Keep the persisted running claim until the effect's audit outcome is durable.
    await store.flush()
  } catch {
    applied = undefined
    audit('pending')
  }
  if (applied === undefined) {
    finishAsk(ask.id, 'interrupted', ASK_CHECK_OUTCOME, store, false)
    return ASK_CHECK_OUTCOME
  }
  return saveClaimedAskOutcome(
    store,
    ask.id,
    applied ? 'done' : 'failed',
    applied ? messages.applied : messages.stale
  )
}
