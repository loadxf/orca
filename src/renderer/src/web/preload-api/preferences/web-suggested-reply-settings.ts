import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { readHostOwnedSetting } from '../../../../../shared/settings/host-owned-settings'

type SuggestedReplySettings = Pick<
  GlobalSettings,
  'nativeChatSuggestNextMessage' | 'nativeChatSuggestionModel'
>

// The paired host writes the suggestions for its chats, so these live on it, never in this browser.

/** The host's values from its settings reply; absent from a host that predates them. */
export function readSuggestedReplySettings(
  settings: Readonly<Record<string, unknown>>
): Partial<SuggestedReplySettings> {
  const enabled = readHostOwnedSetting(settings, 'nativeChatSuggestNextMessage')
  const model = readHostOwnedSetting(settings, 'nativeChatSuggestionModel')
  return {
    ...(enabled === undefined ? {} : { nativeChatSuggestNextMessage: enabled }),
    ...(model === undefined ? {} : { nativeChatSuggestionModel: model })
  }
}

/** The part of a settings change that goes to the host. */
export function suggestedReplySettingUpdates(
  updates: Partial<GlobalSettings>
): Partial<SuggestedReplySettings> {
  return readSuggestedReplySettings(updates)
}

export function hasSuggestedReplySettingUpdates(updates: Partial<GlobalSettings>): boolean {
  return Object.keys(suggestedReplySettingUpdates(updates)).length > 0
}
