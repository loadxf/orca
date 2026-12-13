// The desktop's quick replies for a waiting question the agent gave none (or asked in prose, or asked
// nothing), so the owner can always answer in one tap; Other… still takes their own words.
import type { BotItemQuickReply } from '../../../../src/shared/bots/bot-item-ask'
import type { BotItemNeedsYouTarget } from '../../../../src/shared/bots/bot-item-needs-you-card'
import type { useMobileTranslation } from '../../i18n/use-mobile-translation'

export type MobileT = ReturnType<typeof useMobileTranslation>

export function phoneBotItemFallbackReplies(t: MobileT): BotItemQuickReply[] {
  return [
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
  ]
}

/** What a waiting item asks, as its card and its page's answer card show it: the agent's question,
 *  else "How should it continue?" for a move to Needs you that asks nothing. */
export function phoneBotItemTargetQuestion(
  target: BotItemNeedsYouTarget,
  t: MobileT,
  botName: string
): string {
  return target.kind === 'ask'
    ? target.decision.question
    : target.kind === 'prose'
      ? target.text
      : t('fork.bots.needsYou.continueQuestion', 'How should {{name}} continue?', {
          name: botName
        })
}
