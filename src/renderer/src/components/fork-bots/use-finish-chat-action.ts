import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { runWithFinally } from '@/lib/run-with-finally'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ForkFinishChatResult } from '../../../../shared/fork-bots/fork-chat-actions'
import { botErrorMessage } from '../bots/bot-presentation'
import { forkRefusalText } from './use-fork-bots-settings'

const FINISH_TIMEOUT_MS = 190_000

// Chats being finalized, by host and session: a menu item that closes keeps no state of its own, so
// a second pick while one runs is dropped here instead of reaching the host as a refused repeat.
const inFlight = new Set<string>()

/** Finalize Chat: the chat reviews its open items and memory, then archives itself if nothing is left. */
export function useFinishChatAction({
  target,
  sessionId,
  onArchived
}: {
  target: RuntimeClientTarget
  sessionId: string
  onArchived?: () => void
}): {
  finishing: boolean
  runFinish: () => Promise<ForkFinishChatResult | null>
} {
  const t = useTranslate()
  const [finishing, setFinishing] = useState(false)

  const runFinish = useCallback(async (): Promise<ForkFinishChatResult | null> => {
    const key = JSON.stringify([target, sessionId])
    if (finishing || inFlight.has(key)) {
      return null
    }
    inFlight.add(key)
    setFinishing(true)
    // Shown at once and replaced by the outcome: the review can take minutes, and a menu that
    // offered it has closed.
    const progress = toast.loading(t('fork.finishChat.finishing', 'Finalizing…'))
    return await runWithFinally(
      async () => {
        try {
          const result = await callRuntimeRpc<ForkFinishChatResult>(
            target,
            'bots.fork.finishChat',
            { sessionId },
            { timeoutMs: FINISH_TIMEOUT_MS }
          )
          if (result.outcome === 'archived') {
            toast.success(t('fork.finishChat.archived', 'Chat finalized and archived'), {
              id: progress
            })
            onArchived?.()
          } else {
            toast.info(
              t('fork.finishChat.stillOpen', 'Still open ({{count}})', {
                count: result.items.length
              }),
              { id: progress }
            )
          }
          return result
        } catch (error) {
          toast.error(forkRefusalText(error) ?? botErrorMessage(error), { id: progress })
          return null
        }
      },
      () => {
        inFlight.delete(key)
        setFinishing(false)
      }
    )
  }, [finishing, onArchived, sessionId, t, target])

  return { finishing, runFinish }
}
