import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'
import { runWithFinally } from '@/lib/run-with-finally'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { BotAgentLaunchPicker, type BotAgentSetup } from '@/components/bots/BotAgentLaunchPicker'
import { useBotAgentMenu } from '@/components/bots/use-bot-agent-choices'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ForkContinueWithModelLimit } from '../../../../shared/fork-bots/fork-continue-with-model'
import type { ForkSwitchChatModelResult } from '../../../../shared/fork-bots/fork-chat-actions'
import { forkRefusalText } from './use-fork-bots-settings'

const SWITCH_TIMEOUT_MS = 120_000

export function ForkSwitchModelDialog({
  sessionId,
  target,
  currentAgent,
  currentModel,
  worktreeId,
  onOpenChange
}: {
  sessionId: string
  target: RuntimeClientTarget
  currentAgent: string
  /** The chat's model now, picked first so the dialog opens on where the chat is. */
  currentModel?: string
  worktreeId?: string
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const menu = useBotAgentMenu(LOCAL_EXECUTION_HOST_ID, true, undefined, true)
  const [picked, setPicked] = useState<BotAgentSetup | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [limit, setLimit] = useState<ForkContinueWithModelLimit | null>(null)

  useEffect(() => {
    let active = true
    callRuntimeRpc<ForkContinueWithModelLimit>(target, 'bots.fork.continueWithModelLimit', {
      sessionId
    })
      .catch(() => ({ onlyClaude: false }))
      .then((read) => {
        if (active) {
          setLimit(read)
        }
      })
    return () => {
      active = false
    }
  }, [sessionId, target])

  const choices = limit?.onlyClaude
    ? menu.choices.filter((agent) => agent === 'claude')
    : menu.choices
  const fallback = choices.find((agent) => agent === currentAgent) ?? choices[0]
  const setup =
    picked && choices.includes(picked.agent)
      ? picked
      : fallback
        ? {
            agent: fallback,
            ...(currentModel && fallback === currentAgent
              ? { launch: { model: currentModel } }
              : {})
          }
        : null

  const applySwitch = async (): Promise<void> => {
    if (!setup || busy) {
      return
    }
    setBusy(true)
    setError(null)
    await runWithFinally(
      async () => {
        try {
          const result = await callRuntimeRpc<ForkSwitchChatModelResult>(
            target,
            'bots.fork.switchChatModel',
            {
              sessionId,
              agent: setup.agent,
              ...(setup.launch ? { launch: setup.launch } : {})
            },
            { timeoutMs: SWITCH_TIMEOUT_MS }
          )
          if (result.kind === 'unmatched') {
            setError(t('fork.switchModel.unmatched', 'Could not match the selected model.'))
            return
          }
          toast.success(
            t('fork.switchModel.switched', 'Switched to {{label}}', { label: result.label })
          )
          onOpenChange(false)
          if (result.kind === 'switched') {
            await activateAiVaultStructuredSession(
              {
                structuredSession: { sessionId: result.sessionId, workspaceId: result.workspaceId }
              },
              undefined,
              target
            )
          }
        } catch (failure) {
          setError(forkRefusalText(failure) ?? botErrorMessage(failure))
        }
      },
      () => {
        setBusy(false)
      }
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !busy && onOpenChange(open)}>
      <DialogContent size="form">
        <DialogHeader>
          <DialogTitle>{t('fork.switchModel.title', 'Switch provider')}</DialogTitle>
          <DialogDescription size="compact">
            {t(
              'fork.switchModel.description',
              'Switch this chat to any available provider and model while retaining full context and memory.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-1.5">
          <span className="text-[13px] font-medium">
            {t('fork.switchModel.pickerLabel', 'Provider and model')}
          </span>
          {setup ? (
            <BotAgentLaunchPicker
              model={menu.model}
              choices={choices}
              value={setup}
              worktreeId={worktreeId}
              withPermission={false}
              showChatDefaultHint={false}
              disabled={busy}
              onChange={(next) => setPicked(next)}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              {menu.model.state === 'loading'
                ? t('fork.continueWithModel.loading', 'Finding the agents on this computer…')
                : t(
                    'fork.continueWithModel.noAgents',
                    'No agent on this computer can take the chat.'
                  )}
            </p>
          )}
          {limit?.onlyClaude ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'fork.continueWithModel.onlyClaude',
                "This chat's bot doesn't share its memory with every bot, so the chat continues only on Claude Code, which Orca can keep out of other bots' memory."
              )}
            </p>
          ) : null}
        </div>
        {error ? <DialogError>{error}</DialogError> : null}
        <DialogFooter>
          <DialogCancel disabled={busy} />
          <Button
            type="button"
            size="sm"
            disabled={!setup || !limit || busy}
            onClick={() => void applySwitch()}
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {t('fork.switchModel.confirm', 'Switch')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
