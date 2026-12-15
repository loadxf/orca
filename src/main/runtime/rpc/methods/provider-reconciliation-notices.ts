import { createHash } from 'node:crypto'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../../../shared/agent-session/identity/orca-session-address'
import { ProviderAccountReconciliation } from '../../../../shared/fork-assistant/provider-account-reconciliation'
import { PROVIDER_RECONCILIATION_SENDER } from '../../orchestration/db/messages/message-orca-provenance'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { loadedForkStore } from '../../../fork-store/fork-store'
import { readWillyAudit } from '../../../fork-assistant/willy-owner-authority'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'

const OUTBOX = 'assistant.providerNotices'
const Notice = lazyZodSchema(() =>
  ProviderAccountReconciliation.pick({
    flowId: true,
    account: true,
    provider: true,
    noticeSessionId: true
  })
)
type Notice = Pick<
  ProviderAccountReconciliation,
  'flowId' | 'account' | 'provider' | 'noticeSessionId'
>

function noticeId({ flowId, account }: Notice): string {
  return `msg_pra_${createHash('sha256').update(`${flowId}:${account}`).digest('hex').slice(0, 24)}`
}

export function queueProviderNotice({ flowId, account, provider, noticeSessionId }: Notice): void {
  if (noticeSessionId && isOrcaSessionId(noticeSessionId)) {
    const notice = { flowId, account, provider, noticeSessionId }
    loadedForkStore()?.write(OUTBOX, noticeId(notice), notice)
  }
}

export function deliverProviderNotice(
  runtime: OrcaRuntimeService,
  db: ReturnType<OrcaRuntimeService['getOrchestrationDb']>,
  entry: Notice
): void {
  const { noticeSessionId, flowId, account, provider } = entry
  if (!noticeSessionId || !isOrcaSessionId(noticeSessionId)) {
    return
  }
  const id = noticeId({ noticeSessionId, flowId, account, provider })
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
  entries?: readonly { reconciliation?: ProviderAccountReconciliation }[],
  startup = false
): void {
  try {
    const store = loadedForkStore()
    if (!store) {
      return
    }
    if (store.read(OUTBOX, '@indexed') !== true) {
      for (const { reconciliation } of entries ?? readWillyAudit()) {
        if (reconciliation?.noticeSessionId) {
          queueProviderNotice(reconciliation)
        }
      }
      store.write(OUTBOX, '@indexed', true)
    }
    const pending = store.list(OUTBOX).filter(({ key }) => key !== '@indexed')
    if (pending.length === 0) {
      return
    }
    const db = startup ? runtime.getOrchestrationDb() : runtime.getExistingOrchestrationDb()
    if (!db) {
      return
    }
    for (const { key, value } of pending) {
      try {
        deliverProviderNotice(runtime, db, Notice.parse(value))
        store.delete(OUTBOX, key)
      } catch {
        console.warn('[bots] A provider reconciliation notice was deferred.')
      }
    }
  } catch {
    console.warn(
      '[bots] The reconciliation mailbox was unavailable. A later audit read retries delivery.'
    )
  }
}

export function recoverProviderNoticesOnStartup(runtime: OrcaRuntimeService): void {
  recoverProviderNotices(runtime, undefined, true)
}
