import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore
} from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentSupportsCapability } from '@/runtime/rpc/compatibility/runtime-capability-proof'
import {
  ensureLocalRuntimeCapabilities,
  readLocalRuntimeCapabilitiesOrUnknown
} from '@/runtime/hosts/capabilities/local-runtime-capabilities'
import { selectVisibleAgentOrchestration } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import { selectWorktreeAgentOrchestration } from '@/components/sidebar/workspace-card/activity/worktree-agent-orchestration-index'
import type { AgentStatusOrchestrationContext } from '../../../../shared/agent-status/contracts/agent-status-types'
import { useAppStore } from '@/store/index'
import type { AppState } from '@/store/types'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { toHostSessionPaneKey } from '../../../../shared/workspace-layout/terminal-surface-id'
import { ORCHESTRATION_WORKER_KEEP_OPEN_RUNTIME_CAPABILITY } from '../../../../shared/orchestration/orchestration-runtime-capabilities'
import {
  pollWorkerAutoClose,
  publishWorkerAutoClose,
  readPublishedWorkerAutoClose,
  readWorkerAutoCloseReply,
  readWorkerChatParent,
  readWorkerChatReply,
  subscribeWorkerAutoClose,
  type WorkerAutoCloseState,
  type WorkerChatParent
} from '../../../../shared/orchestration/workers/worker-auto-close'

/** A terminal pane, or a chat named by session: its owning host resolves the pane credential. */
export type WorkerAutoCloseSubject = { paneKey: string } | { sessionId: string }

const RPC_OPTIONS = { suppressFeatureInteraction: true }

/** The subject as its host names it: a mirrored `web-terminal-` pane goes back to the host's own key. */
export function hostWorkerSubject(
  target: RuntimeClientTarget,
  subject: WorkerAutoCloseSubject
): WorkerAutoCloseSubject {
  return target.kind === 'environment' && 'paneKey' in subject
    ? { paneKey: toHostSessionPaneKey(subject.paneKey) }
    : subject
}

// An older host lacks the methods; asking its advertised capabilities first costs it no request.
async function hostKeepsWorkersOpen(target: RuntimeClientTarget): Promise<boolean> {
  if (target.kind === 'environment') {
    return runtimeEnvironmentSupportsCapability(
      target.environmentId,
      ORCHESTRATION_WORKER_KEEP_OPEN_RUNTIME_CAPABILITY
    )
  }
  await ensureLocalRuntimeCapabilities()
  return (
    readLocalRuntimeCapabilitiesOrUnknown()?.includes(
      ORCHESTRATION_WORKER_KEEP_OPEN_RUNTIME_CAPABILITY
    ) === true
  )
}

export function readWorkerAutoClose(
  target: RuntimeClientTarget,
  subject: WorkerAutoCloseSubject
): Promise<WorkerAutoCloseState | null> {
  return hostKeepsWorkersOpen(target)
    .then((supported) =>
      supported
        ? callRuntimeRpc<unknown>(
            target,
            'orchestration.workerAutoClose',
            hostWorkerSubject(target, subject),
            RPC_OPTIONS
          )
        : null
    )
    .then(readWorkerAutoCloseReply)
    .catch(() => null)
}

// Only a yes is kept: a chat asked about before its worker record lands is asked again next time.
const workerChats = new Set<string>()
// Who started each, as last said: a chat reused for a follow-up can have a new one.
const workerChatParents = new Map<string, WorkerChatParent>()
const workerChatListeners = new Set<() => void>()
// A worker still being set up has no Dispatch, so no parent yet: asked again a few times.
const PARENT_RETRY_MS = 15_000
const PARENT_ASKS = 8

function subscribeWorkerChats(listener: () => void): () => void {
  workerChatListeners.add(listener)
  return () => {
    workerChatListeners.delete(listener)
  }
}

function runLater(run: () => void, ms: number): () => void {
  const timer = setTimeout(run, ms)
  return () => clearTimeout(timer)
}

function recordWorkerChatParent(key: string, parent: WorkerChatParent | null): void {
  if (parent && JSON.stringify(parent) !== JSON.stringify(workerChatParents.get(key))) {
    workerChatParents.set(key, parent)
    workerChatListeners.forEach((listener) => listener())
  }
}

/** The chat or agent that started a worker chat, once its host has said; null otherwise. */
export function useHostWorkerChatParent(
  target: RuntimeClientTarget | undefined,
  sessionId: string | undefined
): WorkerChatParent | null {
  const key = target && sessionId ? workerAutoCloseKey(target, { sessionId }) : null
  const read = () => (key ? (workerChatParents.get(key) ?? null) : null)
  return useSyncExternalStore(subscribeWorkerChats, read, read)
}

/** Whether a chat runs as a worker by its host's durable record, which a finished dispatch or a
 *  restart keeps; the person then reads the chat but has no composer. */
export function useHostWorkerChat(target: RuntimeClientTarget, sessionId: string): boolean {
  const key = workerAutoCloseKey(target, { sessionId })
  const [worker, setWorker] = useState(() => workerChats.has(key))
  // Asked once per target and session (the key), whatever object the target arrives as.
  const latest = useRef({ target, sessionId })
  useLayoutEffect(() => {
    latest.current = { target, sessionId }
  })
  useEffect(() => {
    const { target, sessionId } = latest.current
    // A known worker is asked again for its parent only, which a follow-up can change.
    setWorker(workerChats.has(key))
    let live = true
    let cancelRetry = (): void => {}
    let asks = 0
    const ask = (): void => {
      asks += 1
      void hostKeepsWorkersOpen(target)
        .then((supported) =>
          supported
            ? callRuntimeRpc<unknown>(
                target,
                'orchestration.workerAutoClose',
                { sessionId },
                RPC_OPTIONS
              )
            : null
        )
        .then((reply) => ({
          worker: readWorkerChatReply(reply),
          parent: readWorkerChatParent(reply)
        }))
        .catch(() => ({ worker: false, parent: null }))
        .then(({ worker: isWorker, parent }) => {
          if (isWorker) {
            workerChats.add(key)
            recordWorkerChatParent(key, parent)
          }
          if (!live) {
            return
          }
          if (isWorker && parent === null && asks < PARENT_ASKS) {
            cancelRetry = runLater(ask, PARENT_RETRY_MS)
          }
          setWorker(isWorker || workerChats.has(key))
        })
    }
    ask()
    return () => {
      live = false
      cancelRetry()
    }
  }, [key])
  return worker
}

export function setWorkerKeptOpen(
  target: RuntimeClientTarget,
  subject: WorkerAutoCloseSubject,
  keep: boolean
): Promise<WorkerAutoCloseState | null> {
  const key = workerAutoCloseKey(target, subject)
  return callRuntimeRpc<unknown>(
    target,
    'orchestration.workerKeepOpen',
    { ...hostWorkerSubject(target, subject), keep },
    RPC_OPTIONS
  )
    .then(readWorkerAutoCloseReply)
    .then((state) => {
      publishWorkerAutoClose(key, state)
      return state
    })
}

export function workerAutoCloseKey(
  target: RuntimeClientTarget,
  subject: WorkerAutoCloseSubject
): string {
  return JSON.stringify([target, subject])
}

// Changes when the pane's Dispatch or agent moves on, so the host is asked right then; null for non-workers.
function workerActivity(state: AppState, paneKey: string, worktreeId?: string): string | null {
  const context = selectVisibleAgentOrchestration(state)[paneKey]
  if (context) {
    return dispatchActivity(state, paneKey, context)
  }
  if (!worktreeId) {
    return null
  }
  // Any other terminal where a worker runs may be bound to it (its setup or a startup tab); the host knows.
  const workers = Object.entries(selectWorktreeAgentOrchestration(state, worktreeId))
  return workers.length > 0
    ? workers
        .map(([workerPaneKey, worker]) => dispatchActivity(state, workerPaneKey, worker))
        .sort()
        .join('|')
    : null
}

function dispatchActivity(
  state: AppState,
  paneKey: string,
  context: AgentStatusOrchestrationContext
): string {
  return `${context.dispatchId}:${context.dispatchStatus ?? ''}:${state.agentStatusByPaneKey.get(paneKey)?.state ?? ''}`
}

/** The host's auto-close state for a shown pane this client knows is an orchestration worker, plus the
 *  clock its countdown ticks on. Read while `active`, again whenever its Dispatch or agent moves on.
 *  With `worktreeId`, a terminal that is no worker is asked too while a worker runs there. */
export function useWorkerAutoClose(
  target: RuntimeClientTarget,
  subject: WorkerAutoCloseSubject,
  paneKey: string,
  active: boolean,
  worktreeId?: string
): { state: WorkerAutoCloseState | null; nowMs: number; keepOpen: () => void } {
  const key = workerAutoCloseKey(target, subject)
  const subscribe = useCallback(
    (listener: () => void) => subscribeWorkerAutoClose(key, listener),
    [key]
  )
  const state = useSyncExternalStore(subscribe, () => readPublishedWorkerAutoClose(key))
  const activity = useAppStore((s) => workerActivity(s, paneKey, worktreeId))
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (activity === null) {
      // No longer a worker here: drop what it last said so nothing keeps ticking on it.
      publishWorkerAutoClose(key, null)
      return
    }
    if (!active) {
      return
    }
    return pollWorkerAutoClose(
      () => readWorkerAutoClose(target, subject),
      (next) => publishWorkerAutoClose(key, next)
    )
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- key covers target and subject by value.
  }, [key, active, activity])

  const shown = activity === null ? null : state
  const ticking = active && shown !== null && !shown.kept && shown.closesAt !== null
  useEffect(() => {
    if (!ticking) {
      return
    }
    setNowMs(Date.now())
    const interval = setInterval(() => setNowMs(Date.now()), 1_000)
    return () => clearInterval(interval)
  }, [ticking])

  const keepOpen = useCallback(() => {
    publishWorkerAutoClose(key, { kept: true })
    void setWorkerKeptOpen(target, subject, true).catch(() =>
      readWorkerAutoClose(target, subject).then((next) => publishWorkerAutoClose(key, next))
    )
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- key covers target and subject by value.
  }, [key])

  return { state: shown, nowMs, keepOpen }
}

export function workerKeepOpenLabel(t: Translate = translate): string {
  return t('components.orchestration.workerAutoClose.keepOpen', 'Keep open')
}
