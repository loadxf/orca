import { Fragment, useMemo, useState } from 'react'
import { Bot as BotIcon, Loader2 } from 'lucide-react'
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
import { cn } from '@/lib/class-names'
import { runWithFinally } from '@/lib/run-with-finally'
import { useHostBots } from '@/lib/bot-catalog'
import { botHostIdOfTarget } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { openBotSession } from '@/components/bots/bot-session-open'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { isLocalExecutionHost } from '../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ForkHandoffChatResult } from '../../../../shared/fork-bots/fork-chat-actions'
import { forkRefusalText, useForkBotsSettings } from './use-fork-bots-settings'
import { AssistantNameTag } from '../fork-assistant/AssistantNameTag'

const HANDOFF_TIMEOUT_MS = 120_000

export function ForkHandoffBotDialog({
  sessionId,
  target,
  onOpenChange
}: {
  sessionId: string
  target: RuntimeClientTarget
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const targetHostId = botHostIdOfTarget(target)
  const isLocalTarget = isLocalExecutionHost(targetHostId)
  const hostBots = useHostBots(targetHostId)
  const localAssistantId = useForkBotsSettings()?.assistantBotId ?? null
  const assistantId = isLocalTarget ? localAssistantId : null
  // The assistant leads on this computer, set apart from the other bots by a rule.
  const bots = useMemo(() => {
    if (!assistantId) {
      return hostBots
    }
    return [
      ...hostBots.filter((bot) => bot.id === assistantId),
      ...hostBots.filter((bot) => bot.id !== assistantId)
    ]
  }, [hostBots, assistantId])
  const [selectedBotId, setSelectedBotId] = useState<string>(() => bots[0]?.id ?? '')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedBot = bots.find((bot) => bot.id === selectedBotId) ?? bots[0] ?? null

  const applyHandoff = async (): Promise<void> => {
    if (!selectedBot || busy) {
      return
    }
    setBusy(true)
    setError(null)
    await runWithFinally(
      async () => {
        try {
          const result = await callRuntimeRpc<ForkHandoffChatResult>(
            target,
            'bots.fork.handoffChat',
            {
              sessionId,
              targetBotId: selectedBot.id,
              ...(note.trim() ? { note: note.trim() } : {})
            },
            { timeoutMs: HANDOFF_TIMEOUT_MS }
          )
          if (result.kind === 'unmatched') {
            setError(t('fork.handoffBot.notFound', 'Selected bot could not be found.'))
            return
          }
          toast.success(
            t('fork.handoffBot.handedOff', 'Handed off to {{bot}}', { bot: result.botName })
          )
          onOpenChange(false)
          openBotSession(selectedBot, result.sessionId)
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
          <DialogTitle>{t('fork.handoffBot.title', 'Handoff to bot')}</DialogTitle>
          <DialogDescription size="compact">
            {t(
              'fork.handoffBot.description',
              'Send this session and its full context to another bot to continue.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-2">
          {bots.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('fork.handoffBot.noBots', 'No bots are available on this computer.')}
            </p>
          ) : (
            <div
              role="radiogroup"
              aria-label={t('fork.handoffBot.chooseBot', 'Choose a bot')}
              className="scrollbar-sleek flex max-h-56 flex-col gap-1 overflow-y-auto pr-0.5"
            >
              {bots.map((bot, index) => {
                const selected = selectedBot?.id === bot.id
                return (
                  <Fragment key={bot.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={busy}
                      onClick={() => setSelectedBotId(bot.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        selected
                          ? 'border-ring bg-accent text-accent-foreground'
                          : 'border-border bg-transparent text-foreground hover:bg-accent/60'
                      )}
                    >
                      <BotIcon
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 truncate font-medium">{bot.name}</span>
                      {isLocalTarget ? (
                        <AssistantNameTag botId={bot.id} className="mr-auto" />
                      ) : null}
                    </button>
                    {index === 0 &&
                    assistantId !== null &&
                    bot.id === assistantId &&
                    bots.length > 1 ? (
                      <div
                        role="separator"
                        aria-orientation="horizontal"
                        className="my-0.5 h-px shrink-0 bg-border"
                      />
                    ) : null}
                  </Fragment>
                )
              })}
            </div>
          )}
          <div className="grid gap-1">
            <label
              htmlFor="fork-handoff-note"
              className="text-xs font-medium text-muted-foreground"
            >
              {t('fork.handoffBot.noteLabel', 'Handoff note')}
            </label>
            <input
              id="fork-handoff-note"
              type="text"
              value={note}
              disabled={busy}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t('fork.handoffBot.notePlaceholder', 'Optional note for the bot…')}
              className="h-8 w-full rounded-md border border-input bg-input/30 px-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
        {error ? <DialogError>{error}</DialogError> : null}
        <DialogFooter>
          <DialogCancel disabled={busy} />
          <Button
            type="button"
            size="sm"
            disabled={!selectedBot || busy}
            onClick={() => void applyHandoff()}
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {t('fork.handoffBot.confirm', 'Handoff')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
