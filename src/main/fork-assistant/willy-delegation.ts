import { createHash, randomUUID } from 'node:crypto'
import { WillyDelegationScope } from '../../shared/fork-assistant/willy-delegation-scope'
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

export function willySubjectHash(subject: string): string {
  return createHash('sha256').update(subject).digest('hex')
}

export class WillyDelegationLedger {
  private readonly grants = new Map<string, Grant>()
  private readonly revocations = new WeakMap<Grant, AbortController>()
  private switches = Promise.resolve()
  private switchRevision = 0
  private readonly instanceId = randomUUID()
  private available: boolean

  constructor(
    private readonly store: ForkStore,
    private readonly now = Date.now
  ) {
    this.available = this.store.read(SETTINGS, 'enabled') !== false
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
        this.revocations.get(grant)?.abort()
      }
      this.grants.clear()
    }
    const persist = async () => {
      this.store.write(SETTINGS, 'enabled', enabled)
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
    return (
      this.enabled() &&
      this.grants.get(grant.id) === grant &&
      this.now() < grant.expiresAt &&
      (grant.live?.() ?? true)
    )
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
    const grant = this.grants.get(id)
    if (grant) {
      this.revocations.get(grant)?.abort()
    }
    return this.grants.delete(id)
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
