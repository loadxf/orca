import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  DELEGATION_CONTROL_PROPOSAL,
  DelegationControlProposal
} from '../../shared/fork-assistant/delegation-control-approval'
import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { RpcContext } from '../runtime/rpc/core'
import { assertWillyAuthorityCurrent, willyAuthority } from './willy-owner-authority'
import { willyDelegation } from './willy-delegation'
import { askFingerprint, finishAsk, heldMessage, queueAsk } from './assistant-ask-store'
import { runtimeAskAnnouncer } from './assistant-ask-announce'
import { soulRequestHash } from './assistant-soul-approval'

const ControlReview = lazyZodSchema(() =>
  z.strictObject({
    change: DelegationControlProposal,
    version: z.string(),
    actor: z.uuid(),
    actorSessionId: z.string(),
    request: z.string().regex(/^[a-f0-9]{64}$/)
  })
)

export async function proposeDelegationControl(
  change: z.output<typeof DelegationControlProposal>,
  context: RpcContext
) {
  const caller = forkCallerOf(context)
  const authority = willyAuthority(caller, DELEGATION_CONTROL_PROPOSAL)
  const ledger = willyDelegation()
  if (!ledger || !authority || authority.grantId !== null || caller.kind !== 'bot') {
    throw new Error(
      'Only Willy’s verified local owner request can propose a delegation control change.'
    )
  }
  if (change.action === 'revoke' && !ledger.list().some(({ id }) => id === change.grantId)) {
    throw new Error('That grant is no longer active.')
  }
  assertWillyAuthorityCurrent(caller)
  const summary =
    change.action === 'revoke'
      ? `Revoke task grant ${change.grantId}`
      : change.enabled
        ? 'Enable task delegation'
        : 'Turn off task delegation'
  const queued = queueAsk({
    method: DELEGATION_CONTROL_PROPOSAL,
    kind: 'bot-reach',
    summary,
    chatSessionId: caller.sessionId,
    origin: { hostId: 'local', botId: caller.botId, sessionId: caller.sessionId },
    params: ControlReview.parse({
      change,
      version: ledger.policyVersion(),
      actor: caller.botId,
      actorSessionId: caller.sessionId,
      request: soulRequestHash(authority.request.requestId)
    })
  })
  await getActiveForkStore().flush()
  if (!queued.repeat) {
    runtimeAskAnnouncer(context.runtime)(queued.ask)
  }
  return { heldForOwner: { askId: queued.ask.id, message: heldMessage(queued) } }
}

export function matchesDelegationControlReview(ask: AssistantAsk, version: unknown): boolean {
  return (
    version === ask.fingerprint &&
    ask.fingerprint === askFingerprint(ask.method, ask.params) &&
    ControlReview.safeParse(ask.params).success
  )
}

export async function recordDelegationControlDecline(ask: AssistantAsk): Promise<void> {
  const draft = ControlReview.safeParse(ask.params)
  if (draft.success) {
    const { change, actor, actorSessionId, request } = draft.data
    const store = getActiveForkStore()
    store.write('assistant.ownerAction', randomUUID(), {
      at: Date.now(),
      actor,
      actorSessionId,
      request,
      actorKind: 'bot',
      command: 'bots.fork.applyDelegationControl',
      ownerDecision: 'declined',
      grantId: change.action === 'revoke' ? change.grantId : null,
      result: 'declined'
    })
    await store.flush()
  }
}

export async function applyApprovedDelegationControl(ask: AssistantAsk): Promise<string> {
  const store = getActiveForkStore()
  const { change, version, ...source } = ControlReview.parse(ask.params)
  const ledger = willyDelegation()
  const eventId = randomUUID()
  const event = {
    ...source,
    at: Date.now(),
    command: 'bots.fork.applyDelegationControl',
    ownerDecision: 'approved',
    actorKind: 'bot',
    grantId: change.action === 'revoke' ? change.grantId : null
  }
  store.write('assistant.ownerAction', eventId, { ...event, result: 'started' })
  await store.flush()
  let done = false
  try {
    if (ledger && ledger.policyVersion() === version) {
      if (change.action === 'revoke') {
        done =
          ledger.list().some(({ id }) => id === change.grantId) &&
          (await ledger.revokeByOwner(change.grantId))
      } else {
        await ledger.setEnabled(change.enabled)
        done = ledger.enabled() === change.enabled
      }
    }
  } catch {
    done = false
  }
  const message = done
    ? 'Your owner approved the requested delegation control change.'
    : 'The delegation policy or grant changed before approval. Orca did not apply the proposal.'
  store.write('assistant.ownerAction', eventId, { ...event, result: done ? 'succeeded' : 'failed' })
  finishAsk(ask.id, done ? 'done' : 'failed', message, store)
  await store.flush()
  return message
}
