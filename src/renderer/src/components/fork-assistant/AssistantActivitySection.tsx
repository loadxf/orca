// Plan 5.6 (A32): what the assistant did without being asked, newest first, with Undo where Orca
// can put a change back.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import type { AssistantActivity } from '../../../../shared/fork-assistant/assistant-asks'
import { BotPanelSectionHeader } from '../bots/BotPanelSection'
import { useIsAssistant } from './use-is-assistant'

const SHOWN = 8

function useActivity(on: boolean): [readonly AssistantActivity[], () => void] {
  const [lines, setLines] = useState<readonly AssistantActivity[]>([])
  const reload = useCallback(() => {
    void window.api.forkBots
      ?.listActivity()
      .then(setLines)
      .catch(() => setLines([]))
  }, [])
  useEffect(() => {
    if (!on) {
      return undefined
    }
    reload()
    return window.api.forkBots?.onChanged(reload)
  }, [on, reload])
  return [lines, reload]
}

async function undo(id: string): Promise<void> {
  const result = await window.api.forkBots
    .undoActivity({ id })
    .catch((error: unknown) => ({ ok: false as const, message: String(error) }))
  if (!result.ok) {
    toast.error(result.message)
  }
}

export function AssistantActivitySection({ botId }: { botId: string }): React.JSX.Element | null {
  const t = useTranslate()
  const isAssistant = useIsAssistant(botId)
  const [lines, reload] = useActivity(isAssistant)
  const [all, setAll] = useState(false)
  if (!isAssistant || lines.length === 0) {
    return null
  }
  const shown = all ? lines : lines.slice(0, SHOWN)
  return (
    <section aria-label={t('fork.assistant.activity.title', 'What it did')}>
      <BotPanelSectionHeader title={t('fork.assistant.activity.title', 'What it did')} />
      <ul className="flex flex-col gap-1 px-1">
        {shown.map((entry) => (
          <li key={entry.id} className="flex items-start gap-2 text-xs">
            <span className="text-muted-foreground shrink-0 tabular-nums">
              {new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span className="text-foreground min-w-0 flex-1 break-words">{entry.line}</span>
            {entry.undo && !entry.undone ? (
              <Button size="sm" variant="ghost" onClick={() => void undo(entry.id).then(reload)}>
                {t('fork.assistant.activity.undo', 'Undo')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {lines.length > SHOWN && !all ? (
        <Button size="sm" variant="ghost" className="mx-1" onClick={() => setAll(true)}>
          {t('fork.assistant.activity.more', 'Show all')}
        </Button>
      ) : null}
    </section>
  )
}
