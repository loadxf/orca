// The desktop's quick replies for a waiting question the agent gave none (or asked in prose, or asked
// nothing), so the owner can always answer in one tap; Other… still takes their own words.
import { useMemo } from 'react'
import type { BotItemQuickReply } from '../../../../src/shared/bots/bot-item-ask'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'

export function usePhoneBotItemFallbackReplies(): readonly BotItemQuickReply[] {
  const t = useMobileTranslation()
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
