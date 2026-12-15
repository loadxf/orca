import { createHash, randomUUID } from 'node:crypto'
import type { ForkCaller } from '../fork-bots/fork-caller'
import { getActiveForkStore } from '../fork-store/fork-store'
import { assistantBotId } from './assistant-mark'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { willyDelegation, willyGrantAction, type WillyGrant } from './willy-delegation'
import { WillyAuditEntry } from '../../shared/fork-assistant/willy-delegation-scope'
import { willyBusinessRoute } from './willy-business-routes'

const AUDIT = 'assistant.ownerAction'

type VerifiedRequest = {
  requestId: string
  current: () => boolean
}

type Admission = {
  request: VerifiedRequest
  method: string
  grantId: string | null
  use?: () => boolean
}

const admissions = new WeakMap<ForkCaller, Admission>()

export function bindWillyOwnerRequest(
  caller: ForkCaller,
  method: string,
  params: unknown,
  request: VerifiedRequest
): void {
  if (
    caller.kind === 'bot' &&
    !caller.agent &&
    caller.botId === WILLY_BOT_ID &&
    assistantBotId() === WILLY_BOT_ID &&
    willyBusinessRoute(method, params)
  ) {
    admissions.set(caller, { method, request, grantId: null })
  }
}

export function willyAuthority(caller: ForkCaller, method?: string): Admission | undefined {
  const admission = admissions.get(caller)
  if (
    admission &&
    (method === undefined || admission.method === method) &&
    admission.request.current() &&
    assistantBotId() === WILLY_BOT_ID
  ) {
    return admission
  }
  return undefined
}

export function bindWillyDelegate(
  caller: ForkCaller,
  method: string,
  params: unknown,
  grant: WillyGrant,
  current: () => boolean
): void {
  if (caller.kind !== 'bot') {
    return
  }
  const action = willyGrantAction(grant, caller, method, params)
  if (!action) {
    return
  }
  admissions.set(caller, {
    method,
    request: {
      requestId: grant.requestId,
      current: () => willyDelegation()?.current(grant) === true && current()
    },
    grantId: grant.id,
    use: () => willyDelegation()?.consume(grant, action) === true
  })
}

export function assertWillyAuthorityCurrent(caller: ForkCaller): void {
  if (admissions.has(caller) && !willyAuthority(caller)) {
    throw new Error('assistant_authority_expired: the verified request is no longer current.')
  }
}

export async function auditWillyAction<T>(
  caller: ForkCaller,
  invoke: () => Promise<T>
): Promise<T> {
  const admission = admissions.get(caller)
  if (!admission || caller.kind !== 'bot') {
    return invoke()
  }
  const store = getActiveForkStore()
  const id = randomUUID()
  const event = {
    at: Date.now(),
    request: createHash('sha256').update(admission.request.requestId).digest('hex'),
    actor: caller.botId,
    actorSessionId: caller.sessionId,
    actorKind: caller.agent ? 'worker' : 'bot',
    command: admission.method,
    grantId: admission.grantId
  }
  store.write(AUDIT, id, { ...event, result: 'started' })
  await store.flush()
  let result: 'succeeded' | 'failed' = 'failed'
  try {
    assertWillyAuthorityCurrent(caller)
    if (admission.use && !admission.use()) {
      throw new Error(
        'assistant_delegation_refused: that grant action was already used or revoked.'
      )
    }
    const value = await invoke()
    result =
      admission.method === 'orchestration.workerStart' &&
      typeof value === 'object' &&
      value !== null &&
      'state' in value &&
      (value.state === 'failed' || value.state === 'outcome_unknown')
        ? 'failed'
        : 'succeeded'
    return value
  } finally {
    store.write(AUDIT, id, { ...event, result })
    await store.flush()
  }
}

export function readWillyAudit() {
  return getActiveForkStore()
    .list(AUDIT)
    .flatMap(({ key, value }) => {
      const entry = WillyAuditEntry.safeParse(value)
      return entry.success ? [{ ...entry.data, id: key }] : []
    })
    .sort((a, b) => b.at - a.at)
}
