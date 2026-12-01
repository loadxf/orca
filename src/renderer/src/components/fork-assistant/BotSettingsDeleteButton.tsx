import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import { useDeleteBot } from '../bots/use-delete-bot'
import { useIsAssistant } from './use-is-assistant'

/** Delete bot, for every bot but the assistant, which can't be deleted (decision 33). */
export function BotSettingsDeleteButton({
  bot,
  disabled,
  onDeleted
}: {
  bot: Bot
  disabled: boolean
  onDeleted: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const deleteBot = useDeleteBot(bot)
  if (useIsAssistant(bot.id)) {
    return null
  }
  return (
    <div>
      <Button
        variant="ghost-destructive"
        size="sm"
        disabled={disabled}
        onClick={() => void deleteBot().then((deleted) => deleted && onDeleted())}
      >
        <Trash2 />
        {t('bots.settingsView.deleteBot', 'Delete bot…')}
      </Button>
    </div>
  )
}
