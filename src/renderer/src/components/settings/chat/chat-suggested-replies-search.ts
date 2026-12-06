import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import type { SettingsSearchEntry } from '../search/settings-search'

export const getChatSuggestedRepliesSearchEntry = createLocalizedCatalog(
  (): SettingsSearchEntry => ({
    targetSectionId: 'chat-suggested-replies',
    title: translate('fork.suggestedReplies.title', 'Suggest next message'),
    description: translate(
      'fork.suggestedReplies.description',
      'When a chat’s agent finishes, fill the empty message box with the message you’ll likely send next. Nothing is sent until you send it. Each suggestion is one short extra request to the model below.'
    ),
    keywords: [
      ...translateSearchKeyword('fork.suggestedReplies.searchReply', 'suggested reply'),
      ...translateSearchKeyword('fork.suggestedReplies.searchAutofill', 'autofill'),
      ...translateSearchKeyword('fork.suggestedReplies.model', 'Suggestion model')
    ]
  })
)
