import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import * as z from 'zod'
import { Timer } from 'lucide-react-native'
import type { ActionSheetAction } from '../../components/sheets/ActionSheetModal'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../transport/rpc/rpc-operation-result-reader'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { ConnectionState } from '../../transport/connection/connection-state'
import { useOptionalHostProtocolGates } from '../../components/host-connection/host-protocol-gates-context'
import { ORCHESTRATION_WORKER_KEEP_OPEN_RUNTIME_CAPABILITY } from '../../../../src/shared/orchestration/orchestration-runtime-capabilities'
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
} from '../../../../src/shared/orchestration/workers/worker-auto-close'
import type { MobileSessionTab } from './mobile-session-tabs'

export type MobileWorkerSubject = { terminal: string } | { sessionId: string }

export function workerSubjectOf(tab: MobileSessionTab | undefined): MobileWorkerSubject | null {
  if (tab?.type === 'agent-session') {
    return { sessionId: tab.sessionId }
  }
  return tab?.type === 'terminal' && typeof tab.terminal === 'string'
    ? { terminal: tab.terminal }
    : null
}

const autoCloseReplySchema = z.unknown().transform(readWorkerAutoCloseReply)

const workerAutoCloseRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'orchestration.worker-auto-close',
    method: 'orchestration.workerAutoClose',
    acceptance: 'object-result-or-null',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('worker-auto-close', autoCloseReplySchema)
  })
)

const workerKeepOpenSet = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'orchestration.worker-keep-open',
    method: 'orchestration.workerKeepOpen',
    acceptance: 'object-result-or-null',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('worker-keep-open', autoCloseReplySchema)
  })
)

const workerChatRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'orchestration.worker-chat',
    method: 'orchestration.workerAutoClose',
    acceptance: 'object-result-or-null',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant(
      'worker-chat',
      z.unknown().transform((result) => ({
        worker: readWorkerChatReply(result),
        parent: readWorkerChatParent(result)
      }))
    )
  })
)

const REQUEST_OPTIONS = { timeoutMs: 5_000, budgetSpansConnect: true }

// Chats their hosts say run as workers, by the host's own record, which a finished dispatch or a
// restart keeps. A worker stays one, so only a yes is kept; a chat not yet recorded is asked again.
const workerChatIds = new Set<string>()
// Who started each, as last said: a chat reused for a follow-up can have a new one.
const workerChatParents = new Map<string, WorkerChatParent>()
const workerChatListeners = new Set<() => void>()
// Chats whose host has answered whether they are workers, either way.
const answeredChatIds = new Set<string>()
// A worker still being set up has no Dispatch, so no parent yet: asked again a few times.
const PARENT_RETRY_MS = 15_000
const PARENT_ASKS = 8

function recordWorkerChat(sessionId: string, parent: WorkerChatParent | null): void {
  const known = workerChatParents.get(sessionId)
  const newParent = parent !== null && JSON.stringify(parent) !== JSON.stringify(known)
  if (workerChatIds.has(sessionId) && !newParent) {
    return
  }
  workerChatIds.add(sessionId)
  if (parent) {
    workerChatParents.set(sessionId, parent)
  }
  workerChatListeners.forEach((listener) => listener())
}

/** Asks whether the chat is a worker and who started it, again while it has no parent; returns stop. */
function askWorkerChat(client: RpcClient, sessionId: string): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let asks = 0
  const ask = (): void => {
    asks += 1
    void workerChatRead
      .request(client, { sessionId }, REQUEST_OPTIONS)
      .then((reply) => workerChatRead.interpret(reply) ?? null)
      .catch(() => null)
      .then((answer) => {
        if (!answeredChatIds.has(sessionId)) {
          answeredChatIds.add(sessionId)
          workerChatListeners.forEach((listener) => listener())
        }
        if (answer?.worker !== true) {
          return
        }
        recordWorkerChat(sessionId, answer.parent)
        if (!stopped && answer.parent === null && asks < PARENT_ASKS) {
          timer = setTimeout(ask, PARENT_RETRY_MS)
        }
      })
  }
  ask()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

function subscribeWorkerChats(listener: () => void): () => void {
  workerChatListeners.add(listener)
  return () => {
    workerChatListeners.delete(listener)
  }
}

export function readMobileWorkerAutoClose(
  client: RpcClient,
  subject: MobileWorkerSubject
): Promise<WorkerAutoCloseState | null> {
  return workerAutoCloseRead
    .request(client, subject, REQUEST_OPTIONS)
    .then((reply) => workerAutoCloseRead.interpret(reply) ?? null)
    .catch(() => null)
}

export function setMobileWorkerKeptOpen(
  client: RpcClient,
  subject: MobileWorkerSubject,
  keep: boolean
): Promise<WorkerAutoCloseState | null> {
  return workerKeepOpenSet
    .request(client, { ...subject, keep }, REQUEST_OPTIONS)
    .then((reply) => workerKeepOpenSet.interpret(reply) ?? null)
    .then((state) => {
      publishWorkerAutoClose(JSON.stringify(subject), state)
      return state
    })
}

// An older host lacks the methods, so it is never asked.
function useHostKeepsWorkersOpen(): boolean {
  return (
    useOptionalHostProtocolGates()?.hostCapabilities.includes(
      ORCHESTRATION_WORKER_KEEP_OPEN_RUNTIME_CAPABILITY
    ) === true
  )
}

/** The open tab's auto-close state from its host while connected, plus the clock its countdown ticks on. */
export function useMobileWorkerAutoClose(
  client: RpcClient | null,
  connState: ConnectionState,
  subject: MobileWorkerSubject | null
): { state: WorkerAutoCloseState | null; nowMs: number; keepOpen: () => void } {
  const supported = useHostKeepsWorkersOpen()
  const key = subject ? JSON.stringify(subject) : null
  const subscribe = useCallback(
    (listener: () => void) => subscribeWorkerAutoClose(key, listener),
    [key]
  )
  const state = useSyncExternalStore(subscribe, () => readPublishedWorkerAutoClose(key))
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!key || !client || connState !== 'connected' || !subject || !supported) {
      return
    }
    // Asked on each open, so a worker reused under another parent links to the new one.
    const stopAsking = 'sessionId' in subject ? askWorkerChat(client, subject.sessionId) : null
    const stopPolling = pollWorkerAutoClose(
      () => readMobileWorkerAutoClose(client, subject),
      (next) => publishWorkerAutoClose(key, next)
    )
    return () => {
      stopAsking?.()
      stopPolling()
    }
  }, [client, connState, key, supported])

  const ticking = state !== null && !state.kept && state.closesAt !== null
  useEffect(() => {
    if (!ticking) {
      return
    }
    setNowMs(Date.now())
    const interval = setInterval(() => setNowMs(Date.now()), 1_000)
    return () => clearInterval(interval)
  }, [ticking])

  const keepOpen = useCallback(() => {
    if (key && client && subject) {
      publishWorkerAutoClose(key, { kept: true })
      void setMobileWorkerKeptOpen(client, subject, true).catch(() =>
        readMobileWorkerAutoClose(client, subject).then((next) => publishWorkerAutoClose(key, next))
      )
    }
  }, [client, key])

  return { state, nowMs, keepOpen }
}

/** Whether this chat is an orchestration worker (a bot's or another agent's), from the reads the
 *  open tab's auto-close strip already makes: its countdown, or its host's worker record. */
/** Whether the chat's worker answer is in, or none will come (a host too old to say). */
export function useMobileWorkerChatKnown(sessionId: string | null | undefined): boolean {
  const supported = useHostKeepsWorkersOpen()
  const read = () => (sessionId ? answeredChatIds.has(sessionId) : false)
  return useSyncExternalStore(subscribeWorkerChats, read, read) || !supported
}

/** Whether this phone has heard the chat is a worker's, read once (a list's long-press). */
export function isMobileWorkerChat(sessionId: string): boolean {
  return (
    readPublishedWorkerAutoClose(JSON.stringify({ sessionId })) !== null ||
    workerChatIds.has(sessionId)
  )
}

export function useMobileWorkerChat(sessionId: string | null | undefined): boolean {
  const key = sessionId ? JSON.stringify({ sessionId }) : null
  const subscribe = useCallback(
    (listener: () => void) => subscribeWorkerAutoClose(key, listener),
    [key]
  )
  const read = () => readPublishedWorkerAutoClose(key)
  const counting = useSyncExternalStore(subscribe, read, read) !== null
  const readRecord = () => (sessionId ? workerChatIds.has(sessionId) : false)
  const recorded = useSyncExternalStore(subscribeWorkerChats, readRecord, readRecord)
  return counting || recorded
}

/** The chat or agent that started this worker chat, once its host has said; null otherwise. */
export function useMobileWorkerChatParent(
  sessionId: string | null | undefined
): WorkerChatParent | null {
  const read = () => (sessionId ? (workerChatParents.get(sessionId) ?? null) : null)
  return useSyncExternalStore(subscribeWorkerChats, read, read)
}

/** For a long-pressed worker tab the user kept open: the sheet's Allow Auto-Close, else nothing. */
export function useMobileAllowAutoCloseActions(
  client: RpcClient | null,
  subject: MobileWorkerSubject | null
): ActionSheetAction[] {
  const t = useMobileTranslation()
  const supported = useHostKeepsWorkersOpen()
  const [kept, setKept] = useState<MobileWorkerSubject | null>(null)
  const key = subject ? JSON.stringify(subject) : null
  useEffect(() => {
    setKept(null)
    if (!client || !subject || !supported) {
      return
    }
    let cancelled = false
    void readMobileWorkerAutoClose(client, subject).then((state) => {
      if (!cancelled && state?.kept) {
        setKept(subject)
      }
    })
    return () => {
      cancelled = true
    }
  }, [client, key, supported])
  if (!client || !kept) {
    return []
  }
  return [
    {
      id: 'allowAutoClose',
      label: t('session.sheets.allowAutoClose', 'Allow auto-close'),
      icon: Timer,
      onPress: () => void setMobileWorkerKeptOpen(client, kept, false).catch(() => {})
    }
  ]
}
