import { personSendsOf, typedInOrcaByOwner } from '../bots/bot-typed-in-orca'
import { readHostedRunningTurn } from '../fork-bots/fork-chat-running-turn'
import { forkCallerOf, type ForkCaller } from '../fork-bots/fork-caller'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { sessionCallerOf } from '../runtime/orchestration/addressing/orchestration-caller-identity'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import type { RpcContext, RpcRequest } from '../runtime/rpc/core'
import { assistantBotId } from './assistant-mark'
import { assistantChatTainted } from './assistant-always-allow'
import { requiresExplicitBotApproval } from './assistant-explicit-approval'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { assignedAssistantWorkspace, setAssistantTaskWorkspace } from './assistant-task-workspace'
import { assistantProviderInput, assistantProviderInputCurrent } from './assistant-owner-input'
import {
  isolatesOutsideAssistantContext,
  outsideOwnerLaunch
} from './assistant-outside-owner-launch'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'

type OwnerAdmission =
  | { kind: 'approval-only' }
  | { kind: 'shared-route' | 'owner-turn'; current: () => boolean }
const ownerAdmission = new WeakMap<ForkCaller, OwnerAdmission>()

export async function isOutsideAssistantOwnerToolCall(
  request: RpcRequest,
  context: RpcContext
): Promise<boolean> {
  const caller = forkCallerOf(context)
  if (
    caller.kind !== 'bot' ||
    caller.agent ||
    caller.botId !== assistantBotId() ||
    caller.launchFence === undefined ||
    context.caller?.kind !== 'local-cli' ||
    context.plugin ||
    context.pairedDeviceId ||
    context.orchestrationCaller?.kind === 'peer'
  ) {
    return false
  }
  const named = [
    sessionCallerOf(context.orchestrationCaller)?.sessionId,
    request.orchestrationCompatibilityEvidence?.agentSessionId,
    typeof request.params === 'object' && request.params !== null
      ? Object.getOwnPropertyDescriptor(request.params, 'callerSessionId')?.value
      : undefined
  ]
  if (named.some((id) => id !== undefined && id !== caller.sessionId)) {
    return false
  }
  const host = getStructuredAgentSessionHost()
  const record = host?.deps.store.getRecord(caller.sessionId)
  if (
    !host ||
    !record ||
    !isolatesOutsideAssistantContext(record) ||
    outsideOwnerLaunch(record)?.fence !== caller.launchFence
  ) {
    return false
  }
  const turn = await readHostedRunningTurn(host, caller.sessionId)
  return (
    !!turn && !!assistantProviderInput(host.deps.store, caller, turn.messages, turn.submissions)
  )
}

// The shared handlers still receive the real bot caller, including on routes that require a person.
const BOT_ROUTES: ReadonlySet<string> = new Set([
  'bots.avatar.upload',
  'bots.avatar.slackIcon.upload',
  'bots.fork.continueWithModel',
  'bots.fork.switchChatModel',
  'bots.fork.handoffChat',
  'bots.fork.finishChat',
  'bots.fork.unarchiveChat',
  'repo.add',
  'repo.create',
  'repo.addRemote'
])

const PROJECT_APPROVAL_ROUTES: ReadonlySet<string> = new Set([
  'repo.add',
  'repo.addRemote',
  'repo.create',
  'repo.clone',
  'projectHostSetup.create',
  'projectHostSetup.setupExistingFolder',
  'projectHostSetup.clone'
])

const BOT_CONFIG_FIELDS: ReadonlySet<string> = new Set([
  'name',
  'agent',
  'launch',
  'avatar',
  'avatarColor',
  'avatarOutfit',
  'lookAtEpoch',
  'lookAtRevision',
  'paused',
  'sidebarOrder',
  'notifications',
  'skillProjects',
  'lookAround',
  'tidyUp'
])

export function assistantOwnerTurn(caller: ForkCaller | undefined): boolean {
  const admission = caller && ownerAdmission.get(caller)
  return (
    caller?.kind === 'bot' &&
    admission !== undefined &&
    admission.kind !== 'approval-only' &&
    admission.current()
  )
}

export function ownerTurnRoute(method: string): boolean {
  return (
    BOT_ROUTES.has(method) ||
    PROJECT_APPROVAL_ROUTES.has(method) ||
    requiresExplicitBotApproval(method, undefined) ||
    method === 'bots.update' ||
    method === 'automation.create' ||
    method === 'automation.update'
  )
}

export function assistantOwnerUsesSharedRoute(context: Pick<RpcContext, 'caller'>): boolean {
  const caller = forkCallerOf(context)
  return ownerAdmission.get(caller)?.kind === 'shared-route' && assistantOwnerTurn(caller)
}

export function assistantOwnerNeedsApproval(context: Pick<RpcContext, 'caller'>): boolean {
  const caller = forkCallerOf(context)
  const admission = ownerAdmission.get(caller)
  return (
    admission?.kind === 'approval-only' ||
    (admission?.kind === 'shared-route' && !assistantOwnerTurn(caller))
  )
}

function usesSharedBotRoute(
  method: string,
  params: unknown,
  runtime: Pick<RpcContext['runtime'], 'showAutomation'>
): boolean {
  if (BOT_ROUTES.has(method)) {
    return true
  }
  if (typeof params !== 'object' || params === null) {
    return false
  }
  if (method === 'projectHostSetup.create' || method === 'projectHostSetup.setupExistingFolder') {
    return 'hostId' in params && params.hostId === LOCAL_EXECUTION_HOST_ID
  }
  if (method === 'bots.update') {
    const updates = 'updates' in params ? params.updates : undefined
    return (
      typeof updates === 'object' &&
      updates !== null &&
      !requiresExplicitBotApproval(method, params) &&
      Object.keys(updates).every((key) => BOT_CONFIG_FIELDS.has(key))
    )
  }
  if (method === 'automation.create') {
    return 'agentId' in params && !('bot' in params && params.bot !== undefined)
  }
  if (method === 'automation.update' && 'id' in params && typeof params.id === 'string') {
    const updates = 'updates' in params ? params.updates : undefined
    if (updates && typeof updates === 'object' && 'bot' in updates && updates.bot !== undefined) {
      return false
    }
    try {
      return runtime.showAutomation(params.id).bot === undefined
    } catch {
      // A missing or unresolvable target has no proven agent schedule to edit directly.
      return false
    }
  }
  return false
}

/** Only a live bot chat responding to a person the host recognized as the owner gets parity. */
export function resolveAssistantOwnerTurn(
  request: RpcRequest,
  context: RpcContext,
  parsedParams: unknown
): Promise<void> | undefined {
  const caller = forkCallerOf(context)
  if (
    context.caller?.kind !== 'local-cli' ||
    context.plugin ||
    caller.kind !== 'bot' ||
    caller.botId !== assistantBotId()
  ) {
    return
  }
  const sessionBot = forkBotOfSession(caller.sessionId)
  if (sessionBot?.botId !== caller.botId || sessionBot.agent !== caller.agent) {
    return
  }
  const { params } = request
  const named = [
    sessionCallerOf(context.orchestrationCaller)?.sessionId,
    request.orchestrationCompatibilityEvidence?.agentSessionId,
    typeof params === 'object' && params !== null
      ? Object.getOwnPropertyDescriptor(params, 'callerSessionId')?.value
      : undefined
  ]
  const chatOf = createChatOrcaSessionIdResolver()
  const chatId = chatOf(caller.sessionId)
  if (named.some((id) => typeof id === 'string' && chatOf(id) !== chatId)) {
    return
  }
  const workerStart = request.method === 'orchestration.workerStart'
  if (caller.agent) {
    const workspace = workerStart ? assignedAssistantWorkspace(caller, context) : undefined
    if (workspace) {
      setAssistantTaskWorkspace(caller, { id: workspace })
    }
    return
  }
  const host = getStructuredAgentSessionHost()
  if (!host) {
    return
  }
  const shared = usesSharedBotRoute(request.method, parsedParams, context.runtime)
  const explicit = requiresExplicitBotApproval(request.method, parsedParams)
  const mayAsk = explicit || shared || PROJECT_APPROVAL_ROUTES.has(request.method)
  const alreadyTainted = assistantChatTainted(caller.sessionId)
  return readHostedRunningTurn(host, caller.sessionId)
    .catch(() => null)
    .then((turn) => {
      if (!turn?.messages.length) {
        return
      }
      const store = host.deps.store
      const record = store.getRecord(caller.sessionId)
      const bound =
        !alreadyTainted &&
        !(record && isolatesOutsideAssistantContext(record)) &&
        named.every((id) => typeof id !== 'string' || id === caller.sessionId)
          ? assistantProviderInput(store, caller, turn.messages, turn.submissions)
          : undefined
      if (bound) {
        const current = () => assistantProviderInputCurrent(caller.sessionId, store, bound)
        if (bound.handover) {
          if (workerStart) {
            setAssistantTaskWorkspace(caller, {
              id: bound.handover.workspaceId,
              handover: bound.handover,
              stillAuthorized: current
            })
          }
          return
        }
        if (!explicit && (!PROJECT_APPROVAL_ROUTES.has(request.method) || shared)) {
          ownerAdmission.set(caller, { kind: shared ? 'shared-route' : 'owner-turn', current })
          return
        }
        ownerAdmission.set(caller, { kind: 'approval-only' })
        return
      }
      const sends = personSendsOf(turn.submissions)
      if (mayAsk && turn.messages.every((item) => typedInOrcaByOwner(item, sends))) {
        ownerAdmission.set(caller, { kind: 'approval-only' })
      }
    })
}
