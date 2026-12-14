// Outside a verified owner turn, the assistant starts worker chats only in its home.
// Check the flags before routing, then check the resolved workspace and launch mode.
import type { Bot } from '../../shared/bot-types'
import type { AgentLaunchMode } from '../../shared/agent-launch/contracts/agent-launch-intent'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { worktreeIdsEqual } from '../../shared/worktree/id'
import { isStructuredWorkerHandle } from '../../shared/orchestration/workers/structured-worker-handle'
import type { ForkCaller } from '../fork-bots/fork-caller'
import { forkBotOfSession } from '../fork-bots/fork-session-bot'
import {
  sessionCallerOf,
  type OrchestrationEntryCaller
} from '../runtime/orchestration/addressing/orchestration-caller-identity'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'
import { assistantBotId } from './assistant-mark'
import { assistantOwnerTurn } from './assistant-owner-turn'
import { assistantTaskWorkspace } from './assistant-task-workspace'

export const ASSISTANT_WORKER_HOME_ONLY =
  'assistant_worker_home_only: the assistant starts worker chats only in its own home: orca orchestration worker-start --agent <agent> --spec "..." --keep-open, without --worktree, --terminal or --on. Hand project work to the bot that works on the project: orca orchestration send --to bot:<name> --type handoff.'

const ELSEWHERE_FLAGS = ['on', 'terminal', 'crossStoreParent', 'adoptTaskId'] as const

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

/** Whether a worker-start's flags reach past the assistant's home: a paired server, a reused pane or
 *  a new workspace. Any other selector is checked once it resolves. */
export function startsWorkerElsewhere(params: unknown): boolean {
  const worktree = field(params, 'worktree')
  return (
    ELSEWHERE_FLAGS.some((key) => field(params, key) !== undefined) ||
    worktree === 'new-child' ||
    worktree === 'new-top-level'
  )
}

/** The assistant's home workspace when it (or an agent it started) makes this start; null for anyone
 *  else, and '' when its bot is gone, so the start has no home to land in. */
export function assistantStarting(
  forkCaller: ForkCaller | undefined,
  callerSession: OrchestrationEntryCaller | undefined,
  bots: () => readonly Bot[]
): string | null {
  const assistantId = assistantBotId()
  if (!assistantId || forkCaller?.kind === 'owner' || assistantOwnerTurn(forkCaller)) {
    return null
  }
  const sessionId = sessionCallerOf(callerSession)?.sessionId
  const isAssistant =
    (forkCaller?.kind === 'bot' && forkCaller.botId === assistantId) ||
    (typeof sessionId === 'string' && forkBotOfSession(sessionId)?.botId === assistantId)
  if (!isAssistant) {
    return null
  }
  const taskWorkspace = assistantTaskWorkspace(forkCaller)
  if (taskWorkspace !== undefined) {
    return taskWorkspace.id
  }
  const assistant = bots().find((bot) => bot.id === assistantId)
  return assistant ? folderWorkspaceKey(assistant.folderWorkspaceId) : ''
}

/** A follow-up Orca placed (never a caller's --terminal) that reuses the chat of a worker the
 *  assistant's own line started: its mode reads as the reused pane's, but it is that chat. */
export function followsUpOwnWorkerChat(
  followUpOf: string | undefined,
  terminal: string | undefined,
  /** Whether that Dispatch's line of creators starts at a chat the check accepts. */
  startedFor: (dispatchId: string, isChat: (sessionId: string) => boolean) => boolean
): boolean {
  const assistantId = assistantBotId()
  return (
    assistantId !== null &&
    followUpOf !== undefined &&
    isStructuredWorkerHandle(terminal) &&
    startedFor(followUpOf, (session) => forkBotOfSession(session)?.botId === assistantId)
  )
}

/** Where the assistant's start resolved to: its existing home workspace, as a chat. */
export function assertAssistantWorkerPlacement(
  assistantHome: string | null,
  start: {
    terminal?: string
    createsWorktree: boolean
    workspaceId: string | undefined
    mode: AgentLaunchMode
    /** From `followsUpOwnWorkerChat`. */
    ownWorkerChat?: boolean
  }
): void {
  if (assistantHome === null) {
    return
  }
  const inHome =
    assistantHome !== '' &&
    start.workspaceId !== undefined &&
    worktreeIdsEqual(start.workspaceId, assistantHome)
  const chat = start.ownWorkerChat === true || (!start.terminal && start.mode === 'structured')
  if (start.createsWorktree || !inHome || !chat) {
    throw new OrchestrationError('forbidden', ASSISTANT_WORKER_HOME_ONLY, { effectsApplied: false })
  }
}
