import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { z } from 'zod'
import { isMobileMethodUnavailableError } from '../transport/rpc/mobile-method-unavailable'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { bindDeferredRpcOperation, defineRpcOperation } from '../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../transport/rpc/rpc-operation-result-reader'

const desktopReviewRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.desktop-review-pending',
    method: 'bots.desktopReview.pending',
    acceptance: 'require-result-or-throw',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('pending', z.boolean())
  })
)

const REVIEW_REFRESH_MS = 5_000
const REVIEW_DENIED_REFRESH_MS = 60_000
const REVIEW_READ_TIMEOUT_MS = 3_000

function connectionEpoch(client: RpcClient): string | null {
  return client.getState() === 'connected'
    ? `${client.getGeneration?.() ?? 0}:${client.getLastConnectedAt()}`
    : null
}

/** Read on an existing connection; a failed, replaced or disconnected read cannot retain the cue. */
export function observeDesktopReview(client: RpcClient, publish: (epoch: string | null) => void) {
  let foreground = AppState.currentState === 'active'
  let activeEpoch: string | null = null
  let connection: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const poll = async (epoch: string, signal: AbortSignal) => {
    let pending = false
    let refreshMs: number | null = REVIEW_REFRESH_MS
    try {
      const reply = await desktopReviewRead.request(client, undefined, {
        signal,
        failWhenDisconnected: true,
        timeoutMs: REVIEW_READ_TIMEOUT_MS
      })
      if (reply.ok) {
        pending = desktopReviewRead.interpret(reply)
      } else if (reply.error.code === 'invalid_argument') {
        refreshMs = REVIEW_DENIED_REFRESH_MS
      } else if (isMobileMethodUnavailableError(reply.error.code, reply.error.message)) {
        refreshMs = null
      }
    } catch {
      // Lack of a current positive read is not an approval signal.
      pending = false
    }
    if (signal.aborted || epoch !== connectionEpoch(client)) {
      return
    }
    publish(pending ? epoch : null)
    if (refreshMs !== null) {
      timer = setTimeout(() => void poll(epoch, signal), refreshMs)
    }
  }
  const cancel = () => {
    connection?.abort()
    clearTimeout(timer)
  }
  const sync = () => {
    const epoch = foreground ? connectionEpoch(client) : null
    if (epoch === activeEpoch) {
      return
    }
    activeEpoch = epoch
    cancel()
    publish(null)
    if (epoch !== null) {
      connection = new AbortController()
      void poll(epoch, connection.signal)
    }
  }
  const stopConnection = client.onStateChange(sync)
  const stopPath = client.onConnectionPathChange?.(sync)
  const appState = AppState.addEventListener('change', (state) => {
    foreground = state === 'active'
    sync()
  })
  sync()
  return () => {
    cancel()
    stopConnection()
    stopPath?.()
    appState.remove()
  }
}

export function useDesktopReviewPending(
  hosts: readonly { client: RpcClient; pairingRejected: boolean }[],
  visible: boolean
): boolean {
  const readers = useRef(new Map<RpcClient, () => void>())
  const [observations, setObservations] = useState<ReadonlyMap<RpcClient, string>>(new Map())

  useEffect(() => {
    const clients = new Set(
      visible ? hosts.filter((host) => !host.pairingRejected).map(({ client }) => client) : []
    )
    const publish = (client: RpcClient, epoch: string | null) => {
      setObservations((current) => {
        if ((current.get(client) ?? null) === epoch) {
          return current
        }
        const next = new Map(current)
        if (epoch === null) {
          next.delete(client)
        } else {
          next.set(client, epoch)
        }
        return next
      })
    }
    for (const [client, stop] of readers.current) {
      if (!clients.has(client)) {
        stop()
        readers.current.delete(client)
        publish(client, null)
      }
    }
    for (const client of clients) {
      if (!readers.current.has(client)) {
        readers.current.set(
          client,
          observeDesktopReview(client, (epoch) => publish(client, epoch))
        )
      }
    }
  }, [visible, hosts])

  useEffect(() => {
    const active = readers.current
    return () => {
      active.forEach((stop) => stop())
      active.clear()
    }
  }, [])

  return (
    visible &&
    hosts.some(
      ({ client, pairingRejected }) =>
        !pairingRejected && observations.get(client) === connectionEpoch(client)
    )
  )
}
