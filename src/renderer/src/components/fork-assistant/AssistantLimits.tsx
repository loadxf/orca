// Plan 7.4 (A40): quiet hours, how much it may say unasked, and its daily caps.
import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { AssistantLimits as Limits } from '../../../../shared/fork-assistant/assistant-asks'

type NumberKey = Exclude<keyof Limits, 'level'>

export function AssistantLimits(): React.JSX.Element | null {
  const t = useTranslate()
  const [limits, setLimits] = useState<Limits | null>(null)
  const [reviewing, setReviewing] = useState(false)
  useEffect(() => {
    void window.api.forkBots?.readLimits().then(setLimits)
  }, [])
  if (!limits) {
    return null
  }
  // Shown as the host kept it: a value it sets back is not left on screen as typed.
  const save = (next: Limits): void => {
    setLimits(next)
    void window.api.forkBots
      ?.writeLimits(next)
      .then(() => window.api.forkBots?.readLimits())
      .then((kept) => kept && setLimits(kept))
  }
  const numbers: { key: NumberKey; label: string }[] = [
    { key: 'quietFrom', label: t('fork.assistant.limits.quietFrom', 'Quiet from (hour, 0–23)') },
    { key: 'quietUntil', label: t('fork.assistant.limits.quietUntil', 'Quiet until (hour, 0–23)') },
    { key: 'messagesPerDay', label: t('fork.assistant.limits.messages', 'Messages to you a day') },
    { key: 'routineRunsPerDay', label: t('fork.assistant.limits.routines', 'Routine runs a day') },
    { key: 'reviewRunsPerDay', label: t('fork.assistant.limits.reviews', 'Review runs a day') }
  ]
  return (
    <section className="flex flex-col gap-2 px-1">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-muted-foreground/80">
          {t('fork.assistant.limits.title', 'Quiet hours and limits')}
        </h3>
        <Button
          size="sm"
          variant="outline"
          disabled={reviewing}
          onClick={() => {
            setReviewing(true)
            void window.api.forkBots
              .reviewNow()
              .then((lines) =>
                toast(
                  lines.length > 0
                    ? lines.join(' ')
                    : t('fork.assistant.review.nothing', 'Nothing new to review.')
                )
              )
              .finally(() => setReviewing(false))
          }}
        >
          {reviewing
            ? t('fork.assistant.review.running', 'Reviewing…')
            : t('fork.assistant.review.now', 'Review chats now')}
        </Button>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>{t('fork.assistant.limits.level', 'Unasked, it may')}</span>
        <Select
          value={limits.level}
          onValueChange={(level) =>
            save({
              ...limits,
              level: level === 'off' || level === 'suggestions' ? level : 'messages'
            })
          }
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="messages">
              {t('fork.assistant.limits.levelMessages', 'Message you')}
            </SelectItem>
            <SelectItem value="suggestions">
              {t('fork.assistant.limits.levelSuggestions', 'Only suggest, no banners')}
            </SelectItem>
            <SelectItem value="off">{t('fork.assistant.limits.levelOff', 'Stay quiet')}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {numbers.map(({ key, label }) => (
        <label key={key} className="flex items-center justify-between gap-2 text-xs">
          <span>{label}</span>
          <Input
            key={`${key}:${limits[key]}`}
            className="w-20"
            type="number"
            defaultValue={limits[key]}
            onBlur={(event) => {
              const typed = event.currentTarget.value
              const value = typed.trim() === '' ? Number.NaN : Number(typed)
              if (!Number.isFinite(value)) {
                event.currentTarget.value = String(limits[key])
                return
              }
              save({ ...limits, [key]: value })
            }}
          />
        </label>
      ))}
    </section>
  )
}
