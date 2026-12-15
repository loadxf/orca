// Plan 5.2 (A19, A20): what the assistant is waiting to do until you say so, at the top of its panel.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import type { AssistantAsk } from '../../../../shared/fork-assistant/assistant-asks'
import { DELEGATION_CONTROL_PROPOSAL } from '../../../../shared/fork-assistant/delegation-control-approval'
import { BotPanelSectionHeader } from '../bots/BotPanelSection'
import { useIsAssistant } from './use-is-assistant'

function useWaitingAsks(on: boolean): [readonly AssistantAsk[], () => void] {
  const [asks, setAsks] = useState<readonly AssistantAsk[]>([])
  const reload = useCallback(() => {
    void window.api.forkBots
      ?.listAsks()
      .then(setAsks)
      .catch(() => setAsks([]))
  }, [])
  useEffect(() => {
    if (!on) {
      return undefined
    }
    reload()
    return window.api.forkBots?.onChanged(reload)
  }, [on, reload])
  return [asks, reload]
}

async function sendAnswer(ask: AssistantAsk, approve: boolean): Promise<void> {
  const action = approve
    ? window.api.forkBots.approveAsk({ id: ask.id, version: ask.fingerprint })
    : window.api.forkBots.declineAsk({ id: ask.id })
  const result = await action.catch((error: unknown) => ({
    ok: false as const,
    message: String(error)
  }))
  if (!result.ok) {
    toast.error(result.message)
  }
}

function soulText(ask: AssistantAsk): string | null {
  const { method, params } = ask
  return method === 'bots.fork.proposeSoul' &&
    typeof params === 'object' &&
    params !== null &&
    'soul' in params &&
    typeof params.soul === 'string'
    ? params.soul
    : null
}

export function AssistantAsksSection({ botId }: { botId: string }): React.JSX.Element | null {
  const t = useTranslate()
  const isAssistant = useIsAssistant(botId)
  const [asks, reload] = useWaitingAsks(isAssistant)
  // Per ask: answering one leaves the others pressable, and its answer ending frees only it.
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const [opened, setOpened] = useState<string | null>(null)
  if (!isAssistant || asks.length === 0) {
    return null
  }
  const answer = (ask: AssistantAsk, approve: boolean): void => {
    setBusy((current) => new Set([...current, ask.id]))
    void sendAnswer(ask, approve).then(() => {
      setBusy((current) => new Set([...current].filter((id) => id !== ask.id)))
      reload()
    })
  }
  return (
    <section aria-label={t('fork.assistant.asks.title', 'Waiting for your OK')}>
      <BotPanelSectionHeader title={t('fork.assistant.asks.title', 'Waiting for your OK')} />
      <ul className="flex flex-col gap-1.5 px-1">
        {asks.map((ask) => {
          const soul = soulText(ask)
          const exactReview = soul !== null || ask.method === DELEGATION_CONTROL_PROPOSAL
          return (
            <li
              key={ask.id}
              className="rounded-md border border-border bg-card px-2.5 py-2 text-xs"
            >
              <p className="text-foreground">{ask.summary}</p>
              {opened === ask.id ? (
                <pre className="mt-1.5 scrollbar-sleek max-h-60 overflow-auto whitespace-pre-wrap break-all rounded bg-muted px-2 py-1 font-mono text-2xs text-muted-foreground">
                  {soul ?? `${ask.method}\n${JSON.stringify(ask.params, null, 2)}`}
                </pre>
              ) : null}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="whitespace-nowrap text-muted-foreground">{ask.id}</span>
                <Button
                  size="inlineText"
                  variant="link"
                  aria-expanded={opened === ask.id}
                  onClick={() => setOpened(opened === ask.id ? null : ask.id)}
                >
                  {opened === ask.id
                    ? t('fork.assistant.asks.hideCall', 'Hide details')
                    : t('fork.assistant.asks.showCall', 'Show exactly what runs')}
                </Button>
              </div>
              <div className="mt-1.5 flex items-center justify-end gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy.has(ask.id)}
                  onClick={() => answer(ask, false)}
                >
                  {t('fork.assistant.asks.decline', 'Decline')}
                </Button>
                <Button
                  size="sm"
                  disabled={busy.has(ask.id) || (exactReview && opened !== ask.id)}
                  onClick={() => answer(ask, true)}
                >
                  {t('fork.assistant.asks.approve', 'Approve')}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
