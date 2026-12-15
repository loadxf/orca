import { createHash, randomUUID } from 'node:crypto'
import type { ForkCaller } from '../fork-bots/fork-caller'
import { getActiveForkStore } from '../fork-store/fork-store'
import { assistantBotId } from './assistant-mark'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { willyDelegation, willyGrantAction, type WillyGrant } from './willy-delegation'
import { WillyAuditEntry } from '../../shared/fork-assistant/willy-delegation-scope'

const AUDIT = 'assistant.ownerAction'

export const WILLY_ASSISTANT_BUSINESS_SETTINGS: ReadonlySet<string> = new Set([
  'bots.fork.assistantSettings',
  'bots.fork.setAssistantLimits',
  'bots.fork.setAssistantRoutines',
  'bots.fork.setAssistantFollowUps',
  'bots.fork.checkAssistantProvider',
  'bots.fork.reviewAssistantChatsNow'
])

// These handlers already resolve their targets on this host. Settings that control trust or
// extend tool access, and methods that can route effects elsewhere, need their own boundary.
const LOCAL_BUSINESS_METHODS = new Set([
  ...WILLY_ASSISTANT_BUSINESS_SETTINGS,
  'bots.create',
  'bots.update',
  'bots.avatar.upload',
  'bots.fork.proposeSoul',
  'bots.fork.proposeSkill',
  'bots.fork.setBotProject',
  'bots.fork.setProjectBots',
  'bots.fork.setProjectInstructions',
  'bots.fork.setProjectLeader',
  'bots.fork.setProjectReportsTo',
  'bots.fork.setBotReportsTo',
  'bots.fork.setBotAgentRules',
  'bots.fork.setBotSkill',
  'bots.fork.rewindChat',
  'bots.fork.continueWithModel',
  'bots.fork.switchChatModel',
  'bots.fork.finishChat',
  'bots.fork.unarchiveChat',
  'bots.fork.approveProjectJoin',
  'bots.groups.create',
  'bots.groups.update',
  'bots.groups.reorder',
  'bots.groups.newThread',
  'bots.groups.renameThread',
  'bots.groups.delete',
  'bots.items.owner.status',
  'bots.items.owner.snooze',
  'automation.update',
  'projectGroup.create',
  'projectGroup.update',
  'repo.setHidden',
  'computer.orcaBot',
  'computer.orcaBots',
  'computer.openOrcaBotSettings',
  'orchestration.send',
  'orchestration.workerStart'
])

const BOT_CONFIG_ALLOWED = new Set([
  'name',
  'agent',
  'launch',
  'avatar',
  'lookAtEpoch',
  'lookAtRevision',
  'avatarColor',
  'avatarOutfit',
  'paused',
  'sidebarOrder',
  'notifications',
  'lookAround',
  'tidyUp'
])

const BOT_CREATE_ALLOWED = new Set(['name', 'agent', 'launch', 'avatar', 'avatarColor', 'seed'])
const PROJECT_GROUP_FIELDS = new Set([
  'name',
  'isCollapsed',
  'tabOrder',
  'rootProjectOrder',
  'color'
])

export function willyBusinessRoute(method: string, params: unknown): boolean {
  if (!LOCAL_BUSINESS_METHODS.has(method)) {
    return false
  }
  if (method === 'orchestration.send' || method === 'orchestration.workerStart') {
    return (
      typeof params === 'object' &&
      params !== null &&
      !('on' in params && params.on !== undefined) &&
      !('onClient' in params && params.onClient !== undefined)
    )
  }
  if (method === 'bots.update') {
    return (
      typeof params === 'object' &&
      params !== null &&
      'updates' in params &&
      typeof params.updates === 'object' &&
      params.updates !== null &&
      Object.keys(params.updates).every((field) => BOT_CONFIG_ALLOWED.has(field))
    )
  }
  if (method === 'bots.create') {
    return (
      typeof params === 'object' &&
      params !== null &&
      Object.keys(params).every((field) => BOT_CREATE_ALLOWED.has(field))
    )
  }
  if (method === 'bots.items.owner.status') {
    return (
      typeof params === 'object' &&
      params !== null &&
      !('comment' in params && params.comment !== undefined)
    )
  }
  if (method === 'bots.fork.rewindChat') {
    return (
      typeof params === 'object' &&
      params !== null &&
      !('resend' in params && params.resend === true)
    )
  }
  if (method === 'bots.fork.continueWithModel' || method === 'bots.fork.switchChatModel') {
    if (
      typeof params !== 'object' ||
      params === null ||
      !('launch' in params) ||
      typeof params.launch !== 'object' ||
      params.launch === null ||
      !('options' in params.launch)
    ) {
      return true
    }
    const options = params.launch.options
    return (
      options === undefined ||
      (typeof options === 'object' &&
        options !== null &&
        Object.keys(options).every((key) => key === 'effort' || key === 'fastMode'))
    )
  }
  if (method === 'automation.update') {
    return (
      typeof params === 'object' &&
      params !== null &&
      'updates' in params &&
      typeof params.updates === 'object' &&
      params.updates !== null &&
      'enabled' in params.updates &&
      typeof params.updates.enabled === 'boolean' &&
      Object.keys(params.updates).length === 1 &&
      !('destination' in params && params.destination !== undefined)
    )
  }
  if (method === 'projectGroup.create') {
    return (
      typeof params === 'object' &&
      params !== null &&
      Object.keys(params).every((key) => key === 'name')
    )
  }
  if (method === 'repo.setHidden') {
    return (
      typeof params === 'object' &&
      params !== null &&
      !('repoHostId' in params && params.repoHostId !== undefined)
    )
  }
  if (method === 'projectGroup.update') {
    return (
      typeof params === 'object' &&
      params !== null &&
      'updates' in params &&
      typeof params.updates === 'object' &&
      params.updates !== null &&
      Object.keys(params.updates).every((key) => PROJECT_GROUP_FIELDS.has(key))
    )
  }
  return true
}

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
