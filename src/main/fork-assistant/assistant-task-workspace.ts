import type {
  AgentJournalRenderItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import type { RpcContext } from '../runtime/rpc/core'
import { resolveStructuredWorkerIdentityForSession } from '../runtime/orchestration/terminal-authority/structured-sessions/structured-worker-authority'
import { sessionCallerOf } from '../runtime/orchestration/addressing/orchestration-caller-identity'
import type { ForkCaller } from '../fork-bots/fork-caller'
import { worktreeIdsEqual } from '../../shared/worktree/id'
import { assistantChatTainted } from './assistant-always-allow'
import { BoundedMap } from '../../shared/collections/bounded-map'
import type { TookOverNotice } from '../../shared/native-chat/took-over-notice'
import type { BotChatHost, BotChatSender } from '../bots/bot-chat-session'
import {
  folderWorkspaceKey,
  workspaceKeyOfRow
} from '../../shared/workspace/identity/workspace-scope'

type Handover = { workspaceId: string; instanceId: string; folderId: string }
type TaskWorkspace = { id: string; handover?: Handover }
type InitialSend = { operationId: string; handover?: Handover }
type InitialSendHost = Pick<BotChatHost, 'deps'>
const initialSends = new WeakMap<InitialSendHost, BoundedMap<string, InitialSend>>()
const taskWorkspaces = new WeakMap<ForkCaller, TaskWorkspace>()

export type BotHandoverSender = {
  kind: 'took-over'
  tookOver: TookOverNotice
  assistantWorkspace?: Handover
}

export function noteInitialBotHandover(
  host: BotChatHost,
  sessionId: string,
  operationId: string,
  from: BotChatSender | undefined
): void {
  if (
    typeof from === 'object' &&
    from.kind === 'took-over' &&
    from.assistantWorkspace &&
    host.deps.store.getConversation(sessionId)?.neverStarted
  ) {
    noteInitialAssistantSend(host, sessionId, operationId, from.assistantWorkspace)
  }
}

// Recorded at a trusted send into a session that has never launched a provider.
export function noteInitialAssistantSend(
  host: InitialSendHost,
  sessionId: string,
  operationId: string,
  handover?: Handover
): void {
  let sessions = initialSends.get(host)
  if (!sessions) {
    sessions = new BoundedMap({ maxEntries: 256 })
    initialSends.set(host, sessions)
  }
  sessions.set(sessionId, { operationId, handover })
}

export async function isHandedToAssistant(
  runtime: Pick<RpcContext['runtime'], 'listWorkspaceLineage'>,
  workspaceId: string,
  instanceId: string,
  folderId: string
): Promise<boolean> {
  const edge = (await runtime.listWorkspaceLineage())[workspaceKeyOfRow(workspaceId)]
  return (
    edge?.parentWorkspaceKey === folderWorkspaceKey(folderId) &&
    edge.parentInstanceId === folderId &&
    edge.childInstanceId === instanceId
  )
}

export function initialAssistantSend(
  host: InitialSendHost,
  sessionId: string,
  messages: readonly AgentJournalRenderItem[],
  submissions: readonly AgentJournalSubmission[]
): InitialSend | undefined {
  const grant = initialSends.get(host)?.get(sessionId)
  const item = messages.length === 1 ? messages[0] : undefined
  if (
    !grant ||
    item?.body.kind !== 'message' ||
    item.body.origin !== (grant.handover ? 'took-over' : undefined)
  ) {
    return undefined
  }
  const sent = submissions.find(
    (submission) =>
      agentJournalSubmissionKey(submission.clientMessageId) === item.itemId ||
      submission.providerItemId === item.itemId
  )
  return sent?.clientMessageId === grant.operationId && sent.queuedMessageId === undefined
    ? grant
    : undefined
}

export function setAssistantTaskWorkspace(caller: ForkCaller, workspace: TaskWorkspace): void {
  taskWorkspaces.set(caller, workspace)
}

export function assistantTaskWorkspace(caller: ForkCaller | undefined): TaskWorkspace | undefined {
  const scope = caller && taskWorkspaces.get(caller)
  return scope && caller?.kind === 'bot' && !assistantChatTainted(caller.sessionId)
    ? scope
    : undefined
}

/** A live Dispatch already grants its authenticated worker a task in a concrete local workspace. */
export function assignedAssistantWorkspace(
  caller: Extract<ForkCaller, { kind: 'bot' }>,
  context: RpcContext
): string | undefined {
  const session = sessionCallerOf(context.orchestrationCaller)
  if (
    !session ||
    session.sessionId !== caller.sessionId ||
    assistantChatTainted(caller.sessionId)
  ) {
    return undefined
  }
  const db = context.runtime.getExistingOrchestrationDb()
  const identity = resolveStructuredWorkerIdentityForSession(caller.sessionId, db)
  if (
    !identity ||
    identity.hostScope.kind !== 'local' ||
    !worktreeIdsEqual(identity.worktreeId, session.workspaceId)
  ) {
    return undefined
  }
  const dispatch = db?.findActiveDispatchForAssignee(identity.handle, identity.paneKey)
  return dispatch?.assignee_orca_session_id === session.orcaSessionId &&
    dispatch.process_incarnation === identity.processIncarnation &&
    !dispatch.capability_revoked_at
    ? identity.worktreeId
    : undefined
}
