import { WillyAuditEntry } from '../../shared/fork-assistant/willy-delegation-scope'
import type { ForkStore } from '../fork-store/fork-store'

const SETTINGS = 'assistant.delegation'
export const WILLY_ACTION_AUDIT = 'assistant.ownerAction'
export const WILLY_OPEN_GRANTS = 'assistant.openGrantAudit'
const AUDIT_INDEX = 'grantAuditIndexed'

function indexLegacyOpenGrants(store: ForkStore): void {
  if (store.read(SETTINGS, AUDIT_INDEX) === true) {
    return
  }
  const issued = new Map<string, typeof WillyAuditEntry._output>()
  const ended = new Set<string>()
  for (const { value } of store.list(WILLY_ACTION_AUDIT)) {
    const row = WillyAuditEntry.safeParse(value).data
    if (!row?.grantId || !row.delegation) {
      continue
    }
    if (row.delegation.event === 'issued') {
      issued.set(row.grantId, row)
    } else if (row.delegation.event !== 'attached') {
      ended.add(row.grantId)
    }
  }
  for (const [id, row] of issued) {
    if (!ended.has(id)) {
      store.write(WILLY_OPEN_GRANTS, id, row)
    }
  }
  store.write(SETTINGS, AUDIT_INDEX, true)
}

export function recordRestartedWillyGrants(store: ForkStore, now: number): void {
  indexLegacyOpenGrants(store)
  for (const { key, value } of store.list(WILLY_OPEN_GRANTS)) {
    const row = WillyAuditEntry.safeParse(value).data
    if (row?.delegation) {
      store.write(WILLY_ACTION_AUDIT, `restart:${key}`, {
        ...row,
        actor: 'system',
        at: now,
        command: 'delegation.restart',
        delegation: { ...row.delegation, event: 'restart' }
      })
    }
    store.delete(WILLY_OPEN_GRANTS, key)
  }
}
