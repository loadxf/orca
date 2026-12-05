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
    if (finishing) {
      return null
    }
    setFinishing(true)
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
            toast.success(t('fork.finishChat.archived', 'Chat finalized and archived'))
            onArchived?.()
          } else {
            toast.info(
              t('fork.finishChat.stillOpen', 'Still open ({{count}})', {
                count: result.items.length
              })
            )
          }
          return result
        } catch (error) {
          toast.error(forkRefusalText(error) ?? botErrorMessage(error))
          return null
        }
      },
      () => {
        setFinishing(false)
      }
    )
  }, [finishing, onArchived, sessionId, t, target])

  return { finishing, runFinish }
}
