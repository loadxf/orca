import { useEffect, useMemo, useState } from 'react'
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { readForkChatEarlier } from '../../../../../../shared/fork-bots/fork-chat-earlier'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'

const NONE: readonly NativeChatMessage[] = []
// Earlier records are closed, so a chat's answer never changes; one read per chat per window.
const read = new Map<string, Promise<readonly NativeChatMessage[]>>()

function readEarlier(target: RuntimeClientTarget, sessionId: string) {
  let pending = read.get(sessionId)
  if (!pending) {
    pending = callRuntimeRpc<unknown>(target, 'bots.fork.readChatEarlier', { sessionId })
      .then(readForkChatEarlier)
      .catch(() => {
        // An older host has no such read; the next open asks again.
        read.delete(sessionId)
        return NONE
      })
    read.set(sessionId, pending)
  }
  return pending
}

/** A chat that went on from earlier records (a model switch, an Edit or Retry in a new record)
 *  shows their rows first; drawn once the chat's own first row is loaded, so they never sit above
 *  a gap of its unloaded history. */
export function useForkChatEarlier(
  sessionId: string,
  target: RuntimeClientTarget,
  messages: NativeChatMessage[],
  startLoaded: boolean
): NativeChatMessage[] {
  const [earlier, setEarlier] = useState<{
    sessionId: string
    rows: readonly NativeChatMessage[]
  }>()
  useEffect(() => {
    let live = true
    void readEarlier(target, sessionId).then((rows) => live && setEarlier({ sessionId, rows }))
    return () => {
      live = false
    }
  }, [sessionId, target])
  const rows = earlier?.sessionId === sessionId ? earlier.rows : NONE
  return useMemo(
    () => (rows.length > 0 && startLoaded ? [...rows, ...messages] : messages),
    [rows, startLoaded, messages]
  )
}
