import { useCallback, useId } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL,
  nativeChatSuggestionAgents,
  nativeChatSuggestionModelOptions,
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
  useServerSettingValue,
  useSettingsHostLabel,
  type HostSettingsReply
} from '../host-scope/use-host-setting'
import { matchesSettingsSearch } from '../search/settings-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { getChatSuggestedRepliesSearchEntry } from './chat-suggested-replies-search'

// Select items can't carry '', which the saved choice uses for "the chat's own".
const CHAT_AGENT = 'chat'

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
  // The agents the picked host disabled, not this app's: that host runs the suggestion.
  const environmentId =
    hostScope.target.kind === 'environment' ? hostScope.target.environmentId : null
  const readDisabled = useCallback((reply: HostSettingsReply) => reply.disabledTuiAgents ?? [], [])
  const serverDisabled = useServerSettingValue({
    environmentId,
    read: readDisabled,
    updateFailedMessage: getHostSettingUpdateFailedMessage(hostLabel, t)
  }).setting
  const entry = getChatSuggestedRepliesSearchEntry()
  if (!forceVisible && !matchesSettingsSearch(query, [entry])) {
    return null
  }
  const disabledAgents = environmentId
    ? serverDisabled.state === 'ready'
      ? serverDisabled.value
      : []
    : settings.disabledTuiAgents
  const on = enabled.setting.state === 'ready' && enabled.setting.value
  const picked = choice.setting.state === 'ready' ? choice.setting.value : null
  const agents = nativeChatSuggestionAgents(disabledAgents)
  const agent = agents.find((candidate) => candidate.id === picked?.agent)
  const defaultLabel = t('fork.suggestedReplies.defaultModel', 'Agent’s default')
  const models = agent ? nativeChatSuggestionModelOptions(agent, defaultLabel) : []
  const pickedModel = picked?.model || NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL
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
                'Only agents that can answer with no tools write suggestions: Claude, Pi, OMP, Jcode and Kimi. Same as the chat uses the chat’s agent when it is one of them, else the first of them installed on this computer.'
              )}
              labelId={agentLabelId}
              control={
                <Select
                  value={agent ? agent.id : CHAT_AGENT}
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
                    {agents.map((candidate) => (
                      <SelectItem key={candidate.id} value={candidate.id}>
                        {candidate.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
            {agent ? (
              <SettingsRow
                label={t('fork.suggestedReplies.modelOf', 'Model')}
                labelId={modelLabelId}
                control={
                  <Select
                    value={pickedModel}
                    disabled={!editable}
                    onValueChange={(value) =>
                      pick({
                        agent: agent.id,
                        model: value === NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL ? '' : value
                      })
                    }
                  >
                    <SelectTrigger size="sm" className="min-w-40" aria-labelledby={modelLabelId}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {/* A model saved from a newer catalog stays selectable. */}
                      {models.some((model) => model.value === pickedModel) ? null : (
                        <SelectItem value={pickedModel}>{pickedModel}</SelectItem>
                      )}
                      {models.map((model) => (
                        <SelectItem key={model.value} value={model.value}>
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
