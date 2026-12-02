// Project Settings › Bots: what every assigned bot is told when it works on the project.
import { useTranslate } from '@/i18n/use-translate'
import { MAX_PROJECT_INSTRUCTIONS_LENGTH } from '../../../../shared/fork-bots/fork-bots-settings-types'
import { ForkSavedTextEditor } from './ForkSavedTextEditor'
import { writeForkBotsSetting } from './use-fork-bots-settings'

export function ForkProjectInstructions({
  projectId,
  saved
}: {
  projectId: string
  saved: string
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <ForkSavedTextEditor
      label={t('fork.bots.projectSettings.instructions', 'Instructions')}
      description={t(
        'fork.bots.projectSettings.instructionsDescription',
        'Every assigned bot is told this when it works on this project.'
      )}
      placeholder={t(
        'fork.bots.projectSettings.instructionsPlaceholder',
        'For example: open a draft pull request for every change.'
      )}
      maxLength={MAX_PROJECT_INSTRUCTIONS_LENGTH}
      saved={saved}
      save={(text) => writeForkBotsSetting('bots.fork.setProjectInstructions', { projectId, text })}
    />
  )
}
