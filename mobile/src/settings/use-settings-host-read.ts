import { useCallback, useEffect, useState } from 'react'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'

export type SettingsHostRead<Value> = {
  /** The last good read for this client and scope; null until one lands. */
  value: Value | null
  /** The latest read failed: why, empty when nothing said. Null otherwise. */
  error: string | null
  /** Reads again, e.g. from a Retry row. */
  retry: () => void
}

/** A settings page's read of one computer, again whenever `reads` changes (a reconnect, the route's
 *  read count) or on Retry. A null client reads nothing, as while offline, and keeps the last answer
 *  so open pages and drafts survive a dropped connection; `read` must be stable. */
export function useSettingsHostRead<Value>(
  client: RpcClient | null,
  read: (client: RpcClient) => Promise<Value>,
  reads: string | number
): SettingsHostRead<Value> {
  const [last, setLast] = useState<{ client: RpcClient; value: Value } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!client) {
      return
    }
    let live = true
    read(client).then(
      (value) => {
        if (live) {
          setLast({ client, value })
          setError(null)
        }
      },
      (failure: unknown) => {
        if (live) {
          setError(failure instanceof Error ? failure.message : '')
        }
      }
    )
    return () => {
      live = false
    }
  }, [client, read, reads, attempt])
  // Retry reads as loading again, not as the failure it is retrying.
  const retry = useCallback(() => {
    setError(null)
    setAttempt((count) => count + 1)
  }, [])
  // Another client's answer is never shown; none (offline) keeps the last one.
  return {
    value: last && (client === null || last.client === client) ? last.value : null,
    error,
    retry
  }
}
