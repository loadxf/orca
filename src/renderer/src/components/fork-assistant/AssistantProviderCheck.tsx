// Plan 4.2 (A34): check what powers the assistant, and say plainly what it doesn't cover.
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { ProviderCheck } from '../../../../shared/fork-assistant/assistant-asks'
import { BOT_AGENTS } from '../../../../shared/bots/bot-record-schemas'

const OWN = 'own'

/** Plan 4.3 (A35): the agent its parts with no tools run on, for a provider that runs a tool without asking. */
function ToolFreeAgent(): React.JSX.Element {
  const t = useTranslate()
  const [agent, setAgent] = useState<string>(OWN)
  useEffect(() => {
    void window.api.forkBots?.readToolFreeAgent().then((value) => setAgent(value ?? OWN))
  }, [])
  const choose = (value: string): void => {
    setAgent(value)
    void window.api.forkBots?.writeToolFreeAgent(value === OWN ? null : value)
  }
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span>{t('fork.assistant.check.toolFree', 'Its chats with no tools run on')}</span>
      <Select value={agent} onValueChange={choose}>
        <SelectTrigger className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value={OWN}>{t('fork.assistant.check.ownAgent', 'Its own agent')}</SelectItem>
          {BOT_AGENTS.map((name) => (
            <SelectItem key={name} value={name}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function AssistantProviderCheck(): React.JSX.Element {
  const t = useTranslate()
  const [check, setCheck] = useState<ProviderCheck | null>(null)
  const [running, setRunning] = useState(false)
  useEffect(() => {
    void window.api.forkBots?.lastProviderCheck().then(setCheck)
  }, [])
  const run = (): void => {
    setRunning(true)
    void window.api.forkBots
      .checkProvider()
      .then(setCheck)
      .finally(() => setRunning(false))
  }
  return (
    <section className="flex flex-col gap-2 px-1">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-muted-foreground/80">
          {t('fork.assistant.check.title', 'What powers it')}
        </h3>
        <Button size="sm" variant="outline" disabled={running} onClick={run}>
          {running
            ? t('fork.assistant.check.running', 'Checking…')
            : t('fork.assistant.check.run', 'Check')}
        </Button>
      </div>
      <ToolFreeAgent />
      {check ? (
        <ul className="flex flex-col gap-1 text-xs">
          {check.lines.map((line) => (
            <li key={line.name} className={line.ok ? 'text-foreground' : 'text-destructive'}>
              {line.ok ? '✓' : '✗'} {line.name}
              <span className="text-muted-foreground"> — {line.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-xs">
          {t(
            'fork.assistant.check.none',
            'Not checked yet. Check runs two short chats on its provider.'
          )}
        </p>
      )}
    </section>
  )
}
