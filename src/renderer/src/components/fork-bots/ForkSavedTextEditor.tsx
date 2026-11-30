// A saved owner-only text (a project's instructions, a bot's agent rules): a draft with Revert and Save.
import { useId, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Button } from '../ui/button'
import { Label } from '../ui/label'
import { Textarea } from '../ui/textarea'

export function ForkSavedTextEditor({
  label,
  description,
  placeholder,
  maxLength,
  saved,
  save,
  className
}: {
  label: string
  description: string
  placeholder: string
  maxLength: number
  saved: string
  /** Sends the text; true once it is saved. */
  save: (text: string) => Promise<boolean>
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  // The draft follows the saved text until the owner types; a save from elsewhere resets it.
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const text = draft && draft.base === saved ? draft.text : saved
  const changed = text !== saved
  const onSave = (): void => {
    setSaving(true)
    void save(text)
      .then((ok) => {
        if (ok) {
          setDraft(null)
        }
      })
      .finally(() => setSaving(false))
  }
  return (
    <div data-settings-row="" className={cn('space-y-2 py-3', className)}>
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Textarea
        id={id}
        value={text}
        maxLength={maxLength}
        rows={5}
        placeholder={placeholder}
        onChange={(event) => setDraft({ base: saved, text: event.target.value })}
      />
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={!changed || saving}
          onClick={() => setDraft(null)}
        >
          {t('fork.bots.savedText.revert', 'Revert')}
        </Button>
        <Button size="sm" disabled={!changed || saving} onClick={onSave}>
          {t('fork.bots.savedText.save', 'Save')}
        </Button>
      </div>
    </div>
  )
}
