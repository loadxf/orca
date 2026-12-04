import { useCallback, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { runWithFinally } from '@/lib/run-with-finally'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ForkFinishChatResult } from '../../../../shared/fork-bots/fork-chat-actions'
import { botErrorMessage } from '../bots/bot-presentation'
import { forkRefusalText } from './use-fork-bots-settings'

const FINISH_TIMEOUT_MS = 190_000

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
            toast.success(t('fork.finishChat.archived', 'Chat finished and archived'))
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

export function ChatFinishPill({
  target,
  sessionId,
  onArchived,
  className
}: {
  target: RuntimeClientTarget
  sessionId: string
  onArchived?: () => void
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const { finishing, runFinish } = useFinishChatAction({ target, sessionId, onArchived })
  const label = finishing
    ? t('fork.finishChat.finishing', 'Finishing…')
    : t('fork.finishChat.action', 'Finish')

  return (
    <button
      type="button"
      data-chat-finish-pill=""
      disabled={finishing}
      aria-label={label}
      title={t(
        'fork.finishChat.tooltip',
        'Review this chat for open items, update memory, and archive if complete'
      )}
      onClick={(event) => {
        event.stopPropagation()
        void runFinish()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.stopPropagation()
        }
      }}
      className={cn(
        'inline-flex h-4.5 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-1.5 text-3xs font-medium leading-none transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring',
        finishing
          ? 'border-border bg-secondary text-foreground opacity-100'
          : 'border-border/50 bg-muted/40 text-muted-foreground opacity-35 hover:border-border hover:bg-secondary hover:text-foreground hover:opacity-100 focus-visible:border-border focus-visible:bg-secondary focus-visible:text-foreground focus-visible:opacity-100',
        className
      )}
    >
      {finishing ? (
        <Loader2
          className="size-2.5 shrink-0 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      ) : (
        <Check className="size-2.5 shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
    </button>
  )
}
