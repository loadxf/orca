// Project Settings › Bots: what every assigned bot is told when it works on the project.
import { useId, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../ui/button'
import { Label } from '../ui/label'
import { Textarea } from '../ui/textarea'
import { MAX_PROJECT_INSTRUCTIONS_LENGTH } from '../../../../shared/fork-bots/fork-bots-settings-types'
import { writeForkBotsSetting } from './use-fork-bots-settings'

export function ForkProjectInstructions({
  projectId,
  saved
}: {
  projectId: string
  saved: string
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  // The draft follows the saved text until the owner types; a save from elsewhere resets it.
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const text = draft && draft.base === saved ? draft.text : saved
  const changed = text !== saved
  const save = (): void => {
    setSaving(true)
    void writeForkBotsSetting('bots.fork.setProjectInstructions', { projectId, text })
      .then((ok) => {
        if (ok) {
          setDraft(null)
        }
      })
      .finally(() => setSaving(false))
  }
  return (
    <div data-settings-row="" className="space-y-2 py-3">
      <div className="space-y-1">
        <Label htmlFor={id}>{t('fork.bots.projectSettings.instructions', 'Instructions')}</Label>
        <p className="text-xs text-muted-foreground">
          {t(
            'fork.bots.projectSettings.instructionsDescription',
            'Every assigned bot is told this when it works on this project.'
          )}
        </p>
      </div>
      <Textarea
        id={id}
        value={text}
        maxLength={MAX_PROJECT_INSTRUCTIONS_LENGTH}
        rows={5}
        placeholder={t(
          'fork.bots.projectSettings.instructionsPlaceholder',
          'For example: open a draft pull request for every change.'
        )}
        onChange={(event) => setDraft({ base: saved, text: event.target.value })}
      />
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={!changed || saving}
          onClick={() => setDraft(null)}
        >
          {t('fork.bots.projectSettings.instructionsRevert', 'Revert')}
        </Button>
        <Button size="sm" disabled={!changed || saving} onClick={save}>
          {t('fork.bots.projectSettings.instructionsSave', 'Save')}
        </Button>
      </div>
    </div>
  )
}
