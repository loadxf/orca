import { personSendsOf, typedInOrcaByOwner } from '../bots/bot-typed-in-orca'
import { readRunningTurn } from '../fork-bots/fork-chat-running-turn'
import { forkCallerOf, type ForkCaller } from '../fork-bots/fork-caller'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { sessionCallerOf } from '../runtime/orchestration/addressing/orchestration-caller-identity'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import type { RpcContext, RpcRequest } from '../runtime/rpc/core'
import { assistantBotId } from './assistant-mark'

const OWNER_TURN = Symbol('assistantOwnerTurn')

// The shared handlers still receive the real bot caller, including on routes that require a person.
const BOT_ROUTES: ReadonlySet<string> = new Set([
  'bots.create',
  'bots.createOffer',
  'bots.avatar.upload',
  'bots.avatar.slackIcon.upload',
  'bots.fork.continueWithModel',
  'bots.fork.switchChatModel',
  'bots.fork.handoffChat',
  'bots.fork.finishChat',
  'bots.fork.unarchiveChat',
  'bots.fork.setBotAgentRules',
  'bots.fork.setBotSkill',
  'bots.fork.setBotMemorySharing',
  'bots.fork.setBotMemoryAgents',
  'bots.fork.setBotProject',
  'bots.fork.setProjectBots',
  'bots.fork.approveProjectJoin',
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
  'tidyUp',
  // These are checked by the shared human-only handler even in a mixed patch.
  'members',
  'addMembers',
  'permissionMode',
  'slackMirror'
])

export function assistantOwnerTurn(caller: ForkCaller | undefined): boolean {
  return caller !== undefined && Object.hasOwn(caller, OWNER_TURN)
}

export function ownerTurnRoute(method: string): boolean {
  return (
    BOT_ROUTES.has(method) ||
    method === 'bots.update' ||
    method === 'automation.create' ||
    method === 'automation.update'
  )
}

export function assistantOwnerUsesSharedRoute(context: Pick<RpcContext, 'caller'>): boolean {
  return (
    Object.getOwnPropertyDescriptor(forkCallerOf(context), OWNER_TURN)?.value === 'shared-bot-route'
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
  if (method === 'bots.update') {
    const updates = 'updates' in params ? params.updates : undefined
    return (
      typeof updates === 'object' &&
      updates !== null &&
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
    caller.agent ||
    caller.botId !== assistantBotId()
  ) {
    return
  }
  const sessionBot = forkBotOfSession(caller.sessionId)
  if (sessionBot?.botId !== caller.botId || sessionBot.agent) {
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
  // If the journal cannot prove the sender, the assistant's ordinary rules still apply.
  return readRunningTurn(context.runtime, caller.sessionId)
    .catch(() => null)
    .then((turn) => {
      if (!turn?.messages.length) {
        return
      }
      const sends = personSendsOf(turn.submissions)
      if (!turn.messages.every((item) => typedInOrcaByOwner(item, sends))) {
        return
      }
      const shared = usesSharedBotRoute(request.method, parsedParams, context.runtime)
      Object.defineProperty(caller, OWNER_TURN, {
        value: shared ? 'shared-bot-route' : 'owner-turn'
      })
    })
}
