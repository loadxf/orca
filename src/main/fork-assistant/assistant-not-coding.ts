// Unverified assistant calls and background turns keep the assistant's workspace and start limits.
import { forkCallerOf } from '../fork-bots/fork-caller'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import { isOwnerRpcCaller } from '../fork-pairing/owner-caller'
import type { RpcContext } from '../runtime/rpc/core'
import { assistantBotId } from './assistant-mark'
import { ASSISTANT_WORKER_HOME_ONLY, startsWorkerElsewhere } from './assistant-worker-fence'
import { namedSessions, TYPES_INTO_CHAT } from './assistant-chat-inbox'
import { assistantOwnerNeedsApproval, assistantOwnerTurn } from './assistant-owner-turn'

export const ASSISTANT_NOT_CODING =
  'assistant_not_coding: this action needs a verified turn started by your owner in Orca. Start a worker chat in your home or hand project work to Foreman or the bot that handles it.'

const REFUSED: ReadonlySet<string> = new Set([
  'worktree.create',
  'folderWorkspace.create',
  'repo.add',
  'repo.clone',
  'repo.create',
  'projectHostSetup.create',
  'projectHostSetup.clone',
  'projectHostSetup.setupExistingFolder',
  'agent.launch',
  'agent.launchReplay',
  'agentSession.create',
  'terminal.createAgentSession',
  'terminal.ensureAgentSession',
  'orchestration.federationAttachStart',
  // The host Coordinator and task dispatch drive any writable terminal or chat, not workers it started.
  'orchestration.dispatch',
  'orchestration.run',
  'terminal.create',
  'terminal.split',
  // Claude agent teams split and type into a pane named by its key, whoever's it is.
  'agentTeams.prepareLaunch',
  'agentTeams.tmuxCompat',
  'terminal.send',
  'orchestration.workerTerminalUserInput'
])

/** What a schedule's fields say about a coding agent: it runs an agent in a workspace, not a bot. */
const CODING_SCHEDULE_FIELDS = ['agentId', 'repo', 'workspace', 'workspaceMode', 'runContext']

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

function startsCodingAgent(method: string, params: unknown): boolean {
  if (method === 'automation.create') {
    return (
      field(params, 'bot') === undefined &&
      CODING_SCHEDULE_FIELDS.some((key) => field(params, key) !== undefined)
    )
  }
  if (method === 'automation.update') {
    const updates = field(params, 'updates')
    return CODING_SCHEDULE_FIELDS.some((key) => field(updates, key) !== undefined)
  }
  return false
}

function typesIntoAnother(method: string, params: unknown, assistantId: string): boolean {
  const named = TYPES_INTO_CHAT.has(method) ? namedSessions(params) : []
  return (
    (method === 'agent.send' && !isAssistantSession(field(params, 'id'), assistantId)) ||
    named === 'every' ||
    named.some((sessionId) => !isAssistantSession(sessionId, assistantId))
  )
}

export function checksAssistantCodingRole(
  method: string,
  params: unknown,
  assistantId: string
): boolean {
  return (
    REFUSED.has(method) ||
    method === 'orchestration.workerStart' ||
    typesIntoAnother(method, params, assistantId)
  )
}

function isAssistantSession(sessionId: unknown, assistantId: string): boolean {
  return typeof sessionId === 'string' && forkBotOfSession(sessionId)?.botId === assistantId
}

/** The call comes from the assistant's chat or an agent it started: by its token, the session the
 *  CLI names, or the `callerSessionId` it passes. */
export function fromAssistant(
  request: { params?: unknown; orchestrationCompatibilityEvidence?: { agentSessionId?: string } },
  context: Pick<RpcContext, 'caller'>,
  assistantId: string
): boolean {
  if (isOwnerRpcCaller(context.caller)) {
    return false
  }
  const caller = forkCallerOf(context)
  return (
    (caller.kind === 'bot' && caller.botId === assistantId) ||
    isAssistantSession(request.orchestrationCompatibilityEvidence?.agentSessionId, assistantId) ||
    isAssistantSession(field(request.params, 'callerSessionId'), assistantId)
  )
}

export function assertAssistantNotCoding(
  request: {
    method: string
    params?: unknown
    orchestrationCompatibilityEvidence?: { agentSessionId?: string }
  },
  context: Pick<RpcContext, 'caller'>
): void {
  const assistantId = assistantBotId()
  if (!assistantId) {
    return
  }
  const { method, params } = request
  if (
    assistantOwnerTurn(forkCallerOf(context)) ||
    assistantOwnerNeedsApproval(context) ||
    !fromAssistant(request, context, assistantId)
  ) {
    return
  }
  // Every command that types into a chat or steers it: the assistant's own chats only.
  if (
    REFUSED.has(method) ||
    typesIntoAnother(method, params, assistantId) ||
    startsCodingAgent(method, params)
  ) {
    throw new Error(ASSISTANT_NOT_CODING)
  }
  // Before routing, since --on sends the start to a paired server.
  if (method === 'orchestration.workerStart' && startsWorkerElsewhere(params)) {
    throw new Error(ASSISTANT_WORKER_HOME_ONLY)
  }
}
