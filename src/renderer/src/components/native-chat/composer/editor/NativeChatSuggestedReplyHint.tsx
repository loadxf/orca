import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

/** Says the box holds Orca's suggestion, not the person's draft, and clears it in one press. */
export function NativeChatSuggestedReplyHint({
  onClear
}: {
  onClear: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="mb-1 flex items-center gap-2 px-1 text-xs text-muted-foreground">
      <span>
        {t('fork.suggestedReplies.hint', 'Suggested reply. Edit it or send it as it is.')}
      </span>
      <Button variant="ghost" size="xs-compact" onClick={onClear}>
        {t('fork.suggestedReplies.clear', 'Clear')}
      </Button>
    </div>
  )
}
