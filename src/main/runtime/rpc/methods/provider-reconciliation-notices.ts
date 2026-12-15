import { createHash } from 'node:crypto'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../../../shared/agent-session/identity/orca-session-address'
import type { ProviderAccountReconciliation } from '../../../../shared/fork-assistant/provider-account-reconciliation'
import { PROVIDER_RECONCILIATION_SENDER } from '../../orchestration/db/messages/message-orca-provenance'
import type { OrcaRuntimeService } from '../../orca-runtime'

export function deliverProviderNotice(
  runtime: OrcaRuntimeService,
  db: ReturnType<OrcaRuntimeService['getOrchestrationDb']>,
  entry: ProviderAccountReconciliation
): void {
  const { noticeSessionId, flowId, account, provider } = entry
  if (!noticeSessionId || !isOrcaSessionId(noticeSessionId)) {
    return
  }
  const id = `msg_pra_${createHash('sha256').update(`${flowId}:${account}`).digest('hex').slice(0, 24)}`
  if (db.getMessageById(id)) {
    return
  }
  const message = db.insertMessage({
    id,
    from: PROVIDER_RECONCILIATION_SENDER,
    orcaAuthored: 'provider-reconciliation',
    to: formatOrcaSessionAddress(noticeSessionId),
    subject: 'Review a provider enrollment',
    body: `Orca recorded a ${provider} enrollment requiring reconciliation (${flowId}). Review the owner audit before taking further action.`,
    type: 'status'
  })
  runtime.notifyMessageArrived(message.to_handle, message.type)
}

export function recoverProviderNotices(
  runtime: OrcaRuntimeService,
  entries: readonly { reconciliation?: ProviderAccountReconciliation }[]
): void {
  try {
    const db = runtime.getExistingOrchestrationDb()
    if (!db) {
      return
    }
    for (const { reconciliation } of entries) {
      if (reconciliation?.noticeSessionId) {
        try {
          deliverProviderNotice(runtime, db, reconciliation)
        } catch {
          console.warn(
            '[bots] A provider reconciliation notice was deferred. It remains in the owner audit.'
          )
        }
      }
    }
  } catch {
    console.warn(
      '[bots] The reconciliation mailbox was unavailable. A later audit read retries delivery.'
    )
  }
}
