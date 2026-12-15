import { createHash, randomUUID } from 'node:crypto'
import {
  WillyAuditEntry,
  WillyDelegationScope
} from '../../shared/fork-assistant/willy-delegation-scope'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { willyDelegatedAction } from './willy-delegated-action'

type Recipient =
  | { kind: 'handoff'; botId: string; messageId: string; sessionId: string }
  | { kind: 'worker'; dispatchId: string; taskId: string }

type Grant = {
  id: string
  requestId: string
  originSessionId?: string
  recipient: Recipient
  subjectHash: string
  scope: WillyDelegationScope
  expiresAt: number
  sessionId?: string
  operationId?: string
  live?: () => boolean
  used?: Set<string>
}

const SETTINGS = 'assistant.delegation'
const LIFETIME_MS = 30 * 60_000
const MAX_GRANTS = 256
const AUDIT = 'assistant.ownerAction'

function restartAudit(store: ForkStore, now: number): void {
  const issued = new Map<string, typeof WillyAuditEntry._output>()
  const ended = new Set<string>()
  for (const { value } of store.list(AUDIT)) {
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
      store.write(AUDIT, randomUUID(), {
        ...row,
        at: now,
        command: 'delegation.restart',
        delegation: { ...row.delegation, event: 'restart' }
      })
    }
  }
}

export function willySubjectHash(subject: string): string {
  return createHash('sha256').update(subject).digest('hex')
}

export class WillyDelegationLedger {
  private readonly grants = new Map<string, Grant>()
  private readonly revocations = new WeakMap<Grant, AbortController>()
  private readonly expiryTimers = new WeakMap<Grant, ReturnType<typeof setTimeout>>()
  private switches = Promise.resolve()
  private switchRevision = 0
  private readonly instanceId = randomUUID()
  private available: boolean

  constructor(
    private readonly store: ForkStore,
    private readonly now = Date.now
  ) {
    this.available = this.store.read(SETTINGS, 'enabled') !== false
    restartAudit(store, this.now())
  }

  private auditGrant(
    grant: Grant,
    event: 'issued' | 'attached' | 'revoked' | 'expired' | 'switch-off',
    actor: 'owner' | typeof WILLY_BOT_ID = WILLY_BOT_ID
  ) {
    const receiver = grant.recipient
    this.store.write(AUDIT, randomUUID(), {
      at: this.now(),
      request: willySubjectHash(grant.requestId),
      actor,
      command: `delegation.${event === 'switch-off' ? 'switchOff' : event}`,
      grantId: grant.id,
      result: 'succeeded',
      delegation: {
        event,
        expiresAt: grant.expiresAt,
        scopes: grant.scope.map((scope) =>
          scope.action === 'business.effect' ? scope.method : scope.action
        ),
        recipientBotId: receiver.kind === 'handoff' ? receiver.botId : WILLY_BOT_ID,
        sessionId:
          grant.sessionId ?? (receiver.kind === 'handoff' ? receiver.sessionId : undefined),
        ...(receiver.kind === 'worker'
          ? { dispatchId: receiver.dispatchId, taskId: receiver.taskId }
          : {})
      }
    })
  }

  enabled(): boolean {
    return this.available
  }

  policyVersion(): string {
    return `${this.instanceId}:${this.switchRevision}`
  }

  setEnabled(enabled: boolean): Promise<void> {
    const revision = ++this.switchRevision
    if (!enabled) {
      this.available = false
      for (const grant of this.grants.values()) {
        this.end(grant.id, 'switch-off', 'owner')
      }
    }
    const persist = async () => {
      this.store.write(SETTINGS, 'enabled', enabled)
      this.store.write(AUDIT, randomUUID(), {
        at: this.now(),
        request: willySubjectHash(this.policyVersion()),
        actor: 'owner',
        command: 'delegation.switch',
        grantId: null,
        result: 'succeeded',
        delegation: { event: 'switch', enabled }
      })
      await this.store.flush()
      if (revision === this.switchRevision) {
        this.available = enabled
      }
    }
    this.switches = this.switches.then(persist, persist)
    return this.switches
  }

  requireCapacity(): void {
    for (const [id, grant] of this.grants) {
      if (!this.current(grant)) {
        this.revoke(id)
      }
    }
    if (!this.enabled() || this.grants.size >= MAX_GRANTS) {
      throw new Error(
        'assistant_delegation_unavailable: delegation is off or has too many active grants.'
      )
    }
  }

  create(
    requestId: string,
    recipient: Recipient,
    subject: string,
    scope: WillyDelegationScope,
    live?: () => boolean,
    originSessionId?: string
  ): Grant {
    this.requireCapacity()
    const grant = {
      id: randomUUID(),
      requestId,
      originSessionId,
      recipient,
      subjectHash: willySubjectHash(subject),
      scope: WillyDelegationScope.parse(scope),
      expiresAt: this.now() + LIFETIME_MS,
      live
    }
    this.grants.set(grant.id, grant)
    this.revocations.set(grant, new AbortController())
    this.auditGrant(grant, 'issued')
    const timer = setTimeout(() => this.end(grant.id, 'expired'), LIFETIME_MS)
    timer.unref?.()
    this.expiryTimers.set(grant, timer)
    return grant
  }

  attach(grant: Grant, sessionId: string, live: () => boolean): boolean {
    if (
      !this.current(grant) ||
      grant.sessionId !== undefined ||
      (grant.recipient.kind === 'handoff' && sessionId !== grant.recipient.sessionId)
    ) {
      return false
    }
    grant.sessionId = sessionId
    const issued = grant.live
    grant.live = () => (issued?.() ?? true) && live()
    this.auditGrant(grant, 'attached')
    return true
  }

  bind(grant: Grant, sessionId: string, operationId: string, live?: () => boolean): boolean {
    if (!this.current(grant) || grant.sessionId !== sessionId || grant.operationId !== undefined) {
      return false
    }
    grant.operationId = operationId
    if (live) {
      const attached = grant.live
      grant.live = () => (attached?.() ?? true) && live()
    }
    return true
  }

  releaseRefusedHandoff(grant: Grant, sessionId: string, operationId: string): void {
    if (
      grant.recipient.kind === 'handoff' &&
      this.current(grant) &&
      grant.sessionId === sessionId &&
      grant.operationId === operationId &&
      !grant.used
    ) {
      delete grant.operationId
    }
  }

  consume(grant: Grant, action: string): boolean {
    if (!this.current(grant) || grant.used?.has(action)) {
      return false
    }
    const used = (grant.used ??= new Set())
    used.add(action)
    return true
  }

  current(grant: Grant): boolean {
    if (this.now() >= grant.expiresAt) {
      this.end(grant.id, 'expired')
      return false
    }
    return this.enabled() && this.grants.get(grant.id) === grant && (grant.live?.() ?? true)
  }

  forRecipient(kind: Recipient['kind'], id: string): Grant | undefined {
    return [...this.grants.values()].find(
      (grant) =>
        this.current(grant) &&
        (grant.recipient.kind === 'worker'
          ? kind === 'worker' && grant.recipient.dispatchId === id
          : kind === 'handoff' && grant.recipient.messageId === id)
    )
  }

  forSession(sessionId: string): Grant | undefined {
    return [...this.grants.values()].find(
      (grant) => grant.sessionId === sessionId && this.current(grant)
    )
  }

  revoke(id: string): boolean {
    return this.end(id, 'revoked')
  }

  async revokeByOwner(id: string): Promise<boolean> {
    const revoked = this.end(id, 'revoked', 'owner')
    await this.store.flush()
    return revoked
  }

  private end(id: string, event: 'revoked' | 'expired' | 'switch-off', actor?: 'owner'): boolean {
    const grant = this.grants.get(id)
    if (grant) {
      this.grants.delete(id)
      clearTimeout(this.expiryTimers.get(grant))
      this.auditGrant(grant, event, actor)
      this.revocations.get(grant)?.abort()
    }
    return !!grant
  }

  revocationSignal(grant: Grant): AbortSignal | undefined {
    return this.revocations.get(grant)?.signal
  }

  list() {
    return [...this.grants.values()]
      .filter((grant) => this.current(grant))
      .map(({ id, recipient, expiresAt }) => ({ id, recipient, expiresAt }))
  }
}

export type WillyGrant = ReturnType<WillyDelegationLedger['create']>
const ledgers = new WeakMap<ForkStore, WillyDelegationLedger>()

export function willyDelegation(): WillyDelegationLedger | undefined {
  let store: ForkStore
  try {
    store = getActiveForkStore()
  } catch {
    return undefined
  }
  let ledger = ledgers.get(store)
  if (!ledger) {
    ledger = new WillyDelegationLedger(store)
    ledgers.set(store, ledger)
  }
  return ledger
}

export function willyGrantAction(
  grant: WillyGrant,
  actor: { botId: string; agent: boolean; sessionId: string },
  method: string,
  params: unknown
): string | undefined {
  const worker = grant.recipient.kind === 'worker'
  if (
    !grant.operationId ||
    actor.agent !== worker ||
    actor.sessionId !== grant.sessionId ||
    actor.botId !== (grant.recipient.kind === 'handoff' ? grant.recipient.botId : WILLY_BOT_ID)
  ) {
    return undefined
  }
  return willyDelegatedAction(grant.scope, method, params)
}
