// Settings › a computer › Chat, as the desktop's Settings › Chat › Suggest next message: the computer
// writes the suggestions for its own chats, so the switch and model live on it.
import { useEffect, useState } from 'react'
import { ListRow } from '../../components/list/ListGroup'
import { PickerModal, type PickerOption } from '../../components/sheets/PickerModal'
import { SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { SettingsEmptyRow, SettingsSection } from '../settings-screen-frame'
import {
  NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL,
  nativeChatSuggestionAgents,
  nativeChatSuggestionModelOptions,
  SAME_AS_CHAT_SUGGESTION_MODEL,
  type NativeChatSuggestionModel
} from '../../../../src/shared/native-chat/settings/native-chat-suggested-replies'
import { isTuiAgent } from '../../../../src/shared/agent-launch/catalog/tui-agent-config'
import {
  computerChatSuggestionsRead,
  computerChatSuggestionsWrite,
  type ComputerChatSuggestions
} from './computer-chat-settings-operations'

// Picker values can't be '', which the saved choice uses for "the chat's own".
const CHAT_AGENT = 'chat'

export function ComputerChatSection(props: {
  client: RpcClient | null
  online: boolean
  /** Changes on each reconnect, so the section reads again. */
  reads: number
  showToast: (message: string) => void
}) {
  const t = useMobileTranslation()
  const { client, online, reads, showToast } = props
  const [read, setRead] = useState<ComputerChatSuggestions | undefined>(undefined)
  const [picking, setPicking] = useState<'agent' | 'model' | null>(null)
  useEffect(() => {
    if (!client || !online) {
      return
    }
    let live = true
    void computerChatSuggestionsRead
      .request(client)
      .then((reply) => live && setRead(computerChatSuggestionsRead.interpret(reply)))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [client, online, reads])

  const title = t('fork.suggestedReplies.title', 'Suggest next message')
  if (read === null) {
    return (
      <SettingsSection title={t('fork.suggestedReplies.sectionTitle', 'Chat')}>
        <SettingsEmptyRow>
          {t(
            'fork.suggestedReplies.updateComputer',
            'Update Orca on this computer to suggest replies in its chats.'
          )}
        </SettingsEmptyRow>
      </SettingsSection>
    )
  }
  const write = async (next: NonNullable<ComputerChatSuggestions>) => {
    if (!client) {
      return
    }
    const previous = read
    setRead(next)
    try {
      computerChatSuggestionsWrite.interpret(
        await computerChatSuggestionsWrite.request(
          client,
          { nativeChatSuggestNextMessage: next.enabled, nativeChatSuggestionModel: next.model },
          { failWhenDisconnected: true }
        )
      )
    } catch (error) {
      setRead(previous)
      showToast(
        error instanceof Error && error.message
          ? error.message
          : t('settings.computer.saveFailed', 'Couldn’t save. Try again.')
      )
    }
  }
  // Only the computer's own tool-free agents it hasn't disabled; another saved pick reads as Same as the chat.
  const agents = nativeChatSuggestionAgents(read?.disabledAgents)
  const agent = agents.find((candidate) => candidate.id === read?.model.agent)
  const sameAsChat = t('fork.suggestedReplies.sameAsChat', 'Same as the chat')
  const defaultModel = t('fork.suggestedReplies.defaultModel', 'Agent’s default')
  const agentOptions: PickerOption[] = [
    { value: CHAT_AGENT, label: sameAsChat },
    ...agents.map((candidate) => ({ value: candidate.id, label: candidate.label }))
  ]
  const modelOptions: PickerOption[] = agent
    ? nativeChatSuggestionModelOptions(agent, defaultModel)
    : []
  const pickedModel = read?.model.model || NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL
  const modelLabel =
    modelOptions.find((option) => option.value === pickedModel)?.label ?? pickedModel
  const disabled = !online || read === undefined
  return (
    <>
      <SettingsSection
        title={t('fork.suggestedReplies.sectionTitle', 'Chat')}
        footer={t(
          'fork.suggestedReplies.description',
          'When a chat’s agent finishes, fill the empty message box with the message you’ll likely send next. Nothing is sent until you send it. Each suggestion is one short extra request to the model below.'
        )}
      >
        <SwitchRow
          label={title}
          value={read?.enabled === true}
          disabled={disabled}
          onChange={(enabled) => read && void write({ ...read, enabled })}
        />
        {read?.enabled ? (
          <ListRow
            title={t('fork.suggestedReplies.model', 'Suggestion model')}
            value={agent?.label ?? sameAsChat}
            picker
            disabled={disabled}
            onPress={() => setPicking('agent')}
          />
        ) : null}
        {read?.enabled && agent ? (
          <ListRow
            title={t('fork.suggestedReplies.modelOf', 'Model')}
            value={modelLabel}
            picker
            disabled={disabled}
            onPress={() => setPicking('model')}
          />
        ) : null}
      </SettingsSection>
      <PickerModal
        visible={picking !== null}
        title={t('fork.suggestedReplies.model', 'Suggestion model')}
        subtitle={
          picking === 'agent'
            ? t(
                'fork.suggestedReplies.modelDescription',
                'Only agents that can answer with no tools write suggestions: Claude, Pi, OMP, Jcode and Kimi. Same as the chat uses the chat’s agent when it is one of them, else the first of them installed on this computer.'
              )
            : undefined
        }
        options={picking === 'model' ? modelOptions : agentOptions}
        selected={picking === 'model' ? pickedModel : (agent?.id ?? CHAT_AGENT)}
        onSelect={(value) => {
          if (!read) {
            return
          }
          const model: NativeChatSuggestionModel =
            picking === 'model' && agent
              ? {
                  agent: agent.id,
                  model: value === NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL ? '' : value
                }
              : isTuiAgent(value)
                ? { agent: value, model: '' }
                : SAME_AS_CHAT_SUGGESTION_MODEL
          void write({ ...read, model })
          setPicking(null)
        }}
        onClose={() => setPicking(null)}
      />
    </>
  )
}
