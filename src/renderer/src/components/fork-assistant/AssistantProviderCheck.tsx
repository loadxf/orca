// Plan 4.2 (A34): check what powers the assistant, and say plainly what it doesn't cover.
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import type { ProviderCheck } from '../../../../shared/fork-assistant/assistant-asks'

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
