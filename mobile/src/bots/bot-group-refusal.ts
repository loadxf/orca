import { mobileForkActionErrorText } from '../fork-bots/mobile-fork-chat-actions'
import type { useMobileTranslation } from '../i18n/use-mobile-translation'
import { botFailureMessage } from './bot-failure-message'

/** A refused group change in the phone's words: a bot failure as it reads, else the host's refusal
 *  (a project's room, the project's limit, a phone not marked as the owner's) without its code. */
export function botGroupRefusalText(
  error: unknown,
  t: ReturnType<typeof useMobileTranslation>
): string {
  return (
    botFailureMessage(error) ??
    mobileForkActionErrorText(error, t('bots.groups.saveFailed', 'Couldn’t save. Try again.'), t)
  )
}
