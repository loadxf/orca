import type { RpcContext } from '../runtime/rpc/core'
import { resolveStructuredWorkerIdentityForSession } from '../runtime/orchestration/terminal-authority/structured-sessions/structured-worker-authority'
import { sessionCallerOf } from '../runtime/orchestration/addressing/orchestration-caller-identity'
import type { ForkCaller } from '../fork-bots/fork-caller'
import { worktreeIdsEqual } from '../../shared/worktree/id'
import { assistantChatTainted } from './assistant-always-allow'
import type { TookOverNotice } from '../../shared/native-chat/took-over-notice'
import type { AssistantHandover } from './assistant-owner-input'
import {
  folderWorkspaceKey,
  workspaceKeyOfRow
} from '../../shared/workspace/identity/workspace-scope'

type TaskWorkspace = { id: string; handover?: AssistantHandover; stillAuthorized?: () => boolean }
const taskWorkspaces = new WeakMap<ForkCaller, TaskWorkspace>()

export type BotHandoverSender = {
  kind: 'took-over'
  tookOver: TookOverNotice
  assistantWorkspace?: AssistantHandover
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

export function setAssistantTaskWorkspace(caller: ForkCaller, workspace: TaskWorkspace): void {
  taskWorkspaces.set(caller, workspace)
}

export function assistantTaskWorkspace(caller: ForkCaller | undefined): TaskWorkspace | undefined {
  const scope = caller && taskWorkspaces.get(caller)
  return scope &&
    caller?.kind === 'bot' &&
    scope.stillAuthorized?.() !== false &&
    !assistantChatTainted(caller.sessionId)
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
