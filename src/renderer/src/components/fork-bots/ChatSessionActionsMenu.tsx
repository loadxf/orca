import { Activity, ArrowLeftRight, Check, Forward, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { SessionOptionDescriptor } from '../../../../shared/native-chat/input/native-chat-session-options'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useForkChatComposerContext } from './ForkChatComposerContext'
import { useFinishChatAction } from './use-finish-chat-action'
import { ForkSwitchModelDialog } from './ForkSwitchModelDialog'
import { ForkHandoffBotDialog } from './ForkHandoffBotDialog'
import { forkChatStatusPrompt } from './fork-chat-status-prompt'

export type ForkChatActionDialogKind = 'switch' | 'handoff' | null

export function ForkChatActionDialogs({
  dialog,
  model,
  onClose
}: {
  dialog: ForkChatActionDialogKind
  /** The chat's model option, whose value the Switch provider dialog opens on. */
  model: SessionOptionDescriptor
  onClose: () => void
}): React.JSX.Element | null {
  const chat = useForkChatComposerContext()
  const currentModel =
    model.kind.type === 'select' ? (model.fallbackModel ?? model.kind.currentValue) : undefined
  if (!chat || !dialog) {
    return null
  }
  return dialog === 'switch' ? (
    <ForkSwitchModelDialog
      sessionId={chat.sessionId}
      target={chat.target}
      currentAgent={chat.agent}
      {...(currentModel ? { currentModel } : {})}
      worktreeId={chat.worktreeId}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    />
  ) : (
    <ForkHandoffBotDialog
      sessionId={chat.sessionId}
      target={chat.target}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    />
  )
}

export function ChatSessionActionsMenu({
  isWorking,
  onClosePopover,
  onOpenDialog
}: {
  isWorking: boolean
  onClosePopover: () => void
  onOpenDialog: (dialog: Exclude<ForkChatActionDialogKind, null>) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const chat = useForkChatComposerContext()
  const { finishing, runFinish } = useFinishChatAction({
    target: chat?.target ?? { kind: 'local' },
    sessionId: chat?.sessionId ?? '',
    onArchived: chat?.onArchived
  })

  if (!chat) {
    return null
  }
  const { sendText } = chat
  const getStatus = (): void => {
    onClosePopover()
    const failed = (): void => {
      toast.error(t('fork.getStatus.failed', 'Couldn’t send the status check'))
    }
    // As a typed message: queued behind a running turn when the composer would queue it.
    void Promise.resolve()
      .then(() => sendText?.(forkChatStatusPrompt(t, chat.goal)))
      .then((sent) => {
        if (sent === false) {
          failed()
        }
      }, failed)
  }

  return (
    <div className="border-b border-border p-1">
      <div className="flex flex-col gap-0.5">
        {sendText ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="w-full justify-start"
            onClick={getStatus}
          >
            <Activity className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>{t('fork.getStatus.menuItem', 'Get status')}</span>
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="w-full justify-start"
          onClick={() => {
            onClosePopover()
            onOpenDialog('switch')
          }}
        >
          <ArrowLeftRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{t('fork.switchModel.menuItem', 'Switch provider…')}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="w-full justify-start"
          onClick={() => {
            onClosePopover()
            onOpenDialog('handoff')
          }}
        >
          <Forward className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{t('fork.handoffBot.menuItem', 'Handoff to bot…')}</span>
        </Button>
        {!isWorking && !chat.isWorking ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={finishing}
            className="w-full justify-start"
            onClick={() => {
              onClosePopover()
              void runFinish()
            }}
          >
            {finishing ? (
              <Loader2
                className="size-3.5 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Check className="size-3.5 shrink-0 text-chat-condition-done" aria-hidden="true" />
            )}
            <span>
              {finishing
                ? t('fork.finishChat.finishing', 'Finalizing…')
                : t('fork.finishChat.action', 'Finalize Chat')}
            </span>
          </Button>
        ) : null}
      </div>
    </div>
  )
}
