// The quick replies a waiting question gets when the agent gave it none (or asked in prose, or asked
// nothing), so the owner can always answer in one click; Other… still takes their own words.
import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { BotItemQuickReply } from '../../../../../shared/bots/bot-item-ask'

export function useBotItemFallbackReplies(): readonly BotItemQuickReply[] {
  const t = useTranslate()
  return useMemo(
    () => [
      {
        label: t('fork.bots.needsYou.goAhead', 'Go ahead'),
        detail: t('fork.bots.needsYou.goAheadDetail', 'Continue with your best judgment'),
        recommended: false
      },
      {
        label: t('fork.bots.needsYou.holdOff', 'Hold off'),
        detail: t('fork.bots.needsYou.holdOffDetail', 'Don’t continue until I reply'),
        recommended: false
      }
    ],
    [t]
  )
}
