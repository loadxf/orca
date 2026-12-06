import { useId } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  nativeChatSuggestionAgents,
  SAME_AS_CHAT_SUGGESTION_MODEL,
  type NativeChatSuggestionModel
} from '../../../../../shared/native-chat/settings/native-chat-suggested-replies'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'
import { SettingsRow, SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import type { SettingsHostScope } from '../host-scope/settings-host-scope'
import {
  getHostSettingUnsupportedNote,
  getHostSettingUpdateFailedMessage,
  useHostSetting,
  useSettingsHostLabel
} from '../host-scope/use-host-setting'
import { matchesSettingsSearch } from '../search/settings-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { getChatSuggestedRepliesSearchEntry } from './chat-suggested-replies-search'

// Select items can't carry '', which the saved choice uses for "the chat's own" and "its default".
const CHAT_AGENT = 'chat'
const DEFAULT_MODEL = 'default'

/** The host that runs a chat writes its suggestions, so both rows read and write the picked host. */
export function ChatSuggestedRepliesSetting({
  settings,
  hostScope,
  forceVisible = false
}: {
  settings: GlobalSettings
  hostScope: SettingsHostScope
  forceVisible?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const query = useAppStore((state) => state.settingsSearchQuery)
  const updateSettingsOrThrow = useAppStore((state) => state.updateSettingsOrThrow)
  const agentLabelId = useId()
  const modelLabelId = useId()
  const hostLabel = useSettingsHostLabel(hostScope.target)
  const hostSetting = {
    owner: hostScope.target,
    localSettings: settings,
    // The throwing variant, so a failed local save shows the toast instead of only logging.
    updateLocalSettings: updateSettingsOrThrow,
    updateFailedMessage: getHostSettingUpdateFailedMessage(hostLabel, t)
  }
  const enabled = useHostSetting({ ...hostSetting, settingKey: 'nativeChatSuggestNextMessage' })
  const choice = useHostSetting({ ...hostSetting, settingKey: 'nativeChatSuggestionModel' })
  const entry = getChatSuggestedRepliesSearchEntry()
  if (!forceVisible && !matchesSettingsSearch(query, [entry])) {
    return null
  }
  const on = enabled.setting.state === 'ready' && enabled.setting.value
  const picked = choice.setting.state === 'ready' ? choice.setting.value : null
  const agents = nativeChatSuggestionAgents().filter(
    (agent) => agent.id === picked?.agent || !settings.disabledTuiAgents?.includes(agent.id)
  )
  const models = agents.find((agent) => agent.id === picked?.agent)?.models ?? []
  const pick = (next: NativeChatSuggestionModel): void => void choice.update(next)
  const editable = choice.setting.state === 'ready' && hostScope.available
  return (
    <SettingsGroup id={entry.targetSectionId} title={entry.title}>
      <SearchableSetting {...entry} forceVisible={forceVisible} className="max-w-none">
        <SettingsSwitchRow
          label={entry.title}
          description={
            enabled.setting.state === 'unsupported'
              ? getHostSettingUnsupportedNote(hostLabel, t)
              : entry.description
          }
          checked={on}
          disabled={enabled.setting.state !== 'ready' || !hostScope.available}
          ariaLabel={entry.title}
          onChange={() => void enabled.update(!on)}
        />
        {on && picked ? (
          <>
            <SettingsRow
              label={t('fork.suggestedReplies.model', 'Suggestion model')}
              description={t(
                'fork.suggestedReplies.modelDescription',
                'Same as the chat uses each chat’s own agent and model. Pick another for a cheaper or faster one.'
              )}
              labelId={agentLabelId}
              control={
                <Select
                  value={picked.agent ?? CHAT_AGENT}
                  disabled={!editable}
                  onValueChange={(value) =>
                    pick(
                      isTuiAgent(value)
                        ? { agent: value, model: '' }
                        : SAME_AS_CHAT_SUGGESTION_MODEL
                    )
                  }
                >
                  <SelectTrigger size="sm" className="min-w-40" aria-labelledby={agentLabelId}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={CHAT_AGENT}>
                      {t('fork.suggestedReplies.sameAsChat', 'Same as the chat')}
                    </SelectItem>
                    {agents.map((agent) => (
                      <SelectItem key={agent.id} value={agent.id}>
                        {agent.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
            {picked.agent ? (
              <SettingsRow
                label={t('fork.suggestedReplies.modelOf', 'Model')}
                labelId={modelLabelId}
                control={
                  <Select
                    value={picked.model || DEFAULT_MODEL}
                    disabled={!editable}
                    onValueChange={(value) =>
                      picked.agent &&
                      pick({ agent: picked.agent, model: value === DEFAULT_MODEL ? '' : value })
                    }
                  >
                    <SelectTrigger size="sm" className="min-w-40" aria-labelledby={modelLabelId}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={DEFAULT_MODEL}>
                        {t('fork.suggestedReplies.defaultModel', 'Agent’s default')}
                      </SelectItem>
                      {/* A model saved from a newer catalog stays selectable. */}
                      {picked.model && !models.some((model) => model.id === picked.model) ? (
                        <SelectItem value={picked.model}>{picked.model}</SelectItem>
                      ) : null}
                      {models.map((model) => (
                        <SelectItem key={model.id} value={model.id}>
                          {model.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                }
              />
            ) : null}
          </>
        ) : null}
      </SearchableSetting>
    </SettingsGroup>
  )
}
