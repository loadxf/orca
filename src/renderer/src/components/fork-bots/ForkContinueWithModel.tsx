// "Continue with another model" on a usage-limit notice (plan 5.7, decision 21): pick an agent and
// model, and the chat goes on there with the chat so far as its context.
import { useEffect, useState } from 'react'
import { BrainCircuit, Loader2 } from 'lucide-react'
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
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { BotAgentLaunchPicker, type BotAgentSetup } from '@/components/bots/BotAgentLaunchPicker'
import { useBotAgentMenu } from '@/components/bots/use-bot-agent-choices'
import { botHostIdOfTarget } from '@/lib/bot-hosts'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { UsageLimitToolButton } from '@/components/native-chat/usage/NativeChatUsageLimitRowControls'
import type { NativeChatStructuredViewProps } from '@/components/native-chat/native-chat-view-types'
import type { NativeChatFileLinkContext } from '@/components/native-chat/links/actions/native-chat-file-link-context'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import { resolveNativeChatSessionContext } from '@/components/native-chat/pane/routing/native-chat-session-context'
import { isTuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import { buildAgentSessionContinuationPrompt } from '../../../../shared/agent-session/conversation-context/agent-session-continuation'
import type {
  ForkContinueWithModelLimit,
  ForkContinueWithModelResult
} from '../../../../shared/fork-bots/fork-continue-with-model'

/** Closing the old chat and starting the new one can wait on an agent that is slow to stop. */
const SWITCH_TIMEOUT_MS = 120_000

export type ForkContinueChat = {
  pane: Omit<NativeChatStructuredViewProps, 'mode'>
  directory: NativeChatFileLinkContext
  messages: readonly NativeChatMessage[]
  epoch: string
}

/** The notice's tool: an icon button like its neighbours. */
export function ForkContinueWithModelTool({
  disabled,
  onClick
}: {
  disabled?: boolean
  onClick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <UsageLimitToolButton
      label={t('fork.continueWithModel.action', 'Continue with another model')}
      disabled={disabled}
      onClick={onClick}
    >
      <BrainCircuit className="size-3.5" />
    </UsageLimitToolButton>
  )
}

/** The chat so far for a host older than the one that builds it from every record, which ignores
 *  this; a host of either age gets one, since an older one requires it. */
async function olderHostPrompt(chat: ForkContinueChat): Promise<string> {
  const context = await resolveNativeChatSessionContext({
    target: chat.pane.target,
    sessionId: chat.pane.sessionId,
    worktreeId: chat.directory.worktreeId,
    epoch: chat.epoch,
    messages: chat.messages
  }).catch(() => null)
  return (
    (context &&
      buildAgentSessionContinuationPrompt(
        {
          sourceKind: 'chat',
          sourceAgent: isTuiAgent(chat.pane.agent) ? chat.pane.agent : null,
          sourceWorkingDirectory: chat.directory.pathBase ?? chat.directory.worktreePath,
          ...context
        },
        'focused'
      )) ||
    'Continue this conversation from where it stopped.'
  )
}

/** The host's switch; `error` is null when the chat so far could not be read. */
async function switchChat(
  chat: ForkContinueChat,
  setup: BotAgentSetup
): Promise<{ continued: ForkContinueWithModelResult } | { error: string | null }> {
  try {
    const continued = await callRuntimeRpc<ForkContinueWithModelResult>(
      chat.pane.target,
      'bots.fork.continueWithModel',
      {
        sessionId: chat.pane.sessionId,
        agent: setup.agent,
        ...(setup.launch ? { launch: setup.launch } : {}),
        prompt: await olderHostPrompt(chat)
      },
      { timeoutMs: SWITCH_TIMEOUT_MS }
    )
    return { continued }
  } catch (failure) {
    return { error: botErrorMessage(failure) || null }
  }
}

/** Whether the chat's bot keeps the switch on Claude Code (plan 5.7); null while the host answers.
 *  The host refuses any other agent itself; this only keeps the picker honest. */
function useChatSwitchLimit(chat: ForkContinueChat): ForkContinueWithModelLimit | null {
  const [limit, setLimit] = useState<ForkContinueWithModelLimit | null>(null)
  const { target, sessionId } = chat.pane
  useEffect(() => {
    let current = true
    callRuntimeRpc<ForkContinueWithModelLimit>(target, 'bots.fork.continueWithModelLimit', {
      sessionId
    })
      // Unread, the picker offers every agent and the host's refusal says why.
      .catch(() => ({ onlyClaude: false }))
      .then((read) => current && setLimit(read))
    return () => {
      current = false
    }
  }, [target, sessionId])
  return limit
}

function ForkContinueWithModelDialog({
  chat,
  onOpenChange
}: {
  chat: ForkContinueChat
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const menu = useBotAgentMenu(botHostIdOfTarget(chat.pane.target), true, undefined, true)
  const [picked, setPicked] = useState<BotAgentSetup | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const limit = useChatSwitchLimit(chat)
  const choices = limit?.onlyClaude
    ? menu.choices.filter((agent) => agent === 'claude')
    : menu.choices
  const fallback = choices.find((agent) => agent !== chat.pane.agent) ?? choices[0]
  const setup =
    picked && choices.includes(picked.agent) ? picked : fallback ? { agent: fallback } : null

  const start = async (): Promise<void> => {
    if (!setup || busy) {
      return
    }
    setBusy(true)
    setError(null)
    const outcome = await switchChat(chat, setup)
    setBusy(false)
    if ('continued' in outcome) {
      onOpenChange(false)
      // The old chat's tab is gone; the chat's new record takes the screen.
      await activateAiVaultStructuredSession(
        { structuredSession: outcome.continued },
        undefined,
        chat.pane.target
      )
      return
    }
    setError(
      outcome.error ??
        t('fork.continueWithModel.noContext', "Couldn't read this chat so far. Try again.")
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !busy && onOpenChange(open)}>
      <DialogContent size="form">
        <DialogHeader>
          <DialogTitle>
            {t('fork.continueWithModel.title', 'Continue with another model')}
          </DialogTitle>
          <DialogDescription size="compact">
            {t(
              'fork.continueWithModel.description',
              'This chat continues on the agent you pick, which is given the chat so far. A line in the chat marks where it changed.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-1.5">
          <span className="text-[13px] font-medium">
            {t('fork.continueWithModel.agent', 'Agent and model')}
          </span>
          {setup ? (
            <BotAgentLaunchPicker
              model={menu.model}
              choices={choices}
              value={setup}
              worktreeId={chat.directory.worktreeId}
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
            onClick={() => void start()}
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {t('fork.continueWithModel.continue', 'Continue')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The tool and, once pressed, its dialog. */
export function ForkContinueWithModel({
  chat,
  disabled
}: {
  chat: ForkContinueChat
  disabled?: boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <ForkContinueWithModelTool disabled={disabled} onClick={() => setOpen(true)} />
      {open ? <ForkContinueWithModelDialog chat={chat} onOpenChange={setOpen} /> : null}
    </>
  )
}
