import { useState } from 'react'
import { ActivityIndicator, FlatList, Keyboard, Text, View } from 'react-native'
import { useMobileSwitchProviders, type MobileSwitchProvider } from './mobile-switch-providers'
import { MobileSegmentedControl } from '../components/controls/MobileSegmentedControl'
import { MobileSearchField } from '../components/controls/MobileSearchField'
import { MobileNoMatchState } from '../components/feedback/MobileStateView'
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { SectionHeader } from '../components/list/ListGroup'
import { ListRow } from '../components/list/ListRow'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../layout/responsive-layout'
import { useMobileColorScheme, useMobileColors } from '../theme/use-mobile-color-scheme'
import type { SessionOptionSelectChoice } from '../../../src/shared/native-chat/input/native-chat-session-options'
import {
  nativeChatModelSearchIndex,
  nativeChatModelSearchMatcher
} from '../../../src/shared/native-chat/input/session-options/native-chat-model-search'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  mobileForkActionErrorText,
  runMobileSwitchChatModel,
  type MobileForkChatOpenTarget
} from './mobile-fork-chat-actions'
import {
  ActionListLoading,
  actionBodyStylesSheet,
  EmptyListState
} from './MobileForkChatActionBodies'
import { useThemedStyles } from '../theme/themed-styles'

type SwitchModel = MobileSwitchProvider['models'][number]

// Per provider list, so the model search's index is built once per list, as the model page's is.
const searchChoices = new WeakMap<readonly SwitchModel[], SessionOptionSelectChoice[]>()

function searchIndexOf(models: readonly SwitchModel[]): ReadonlyMap<string, string> {
  let choices = searchChoices.get(models)
  if (!choices) {
    choices = models.map((model) => ({ value: model.id, label: model.label }))
    searchChoices.set(models, choices)
  }
  return nativeChatModelSearchIndex(choices, (choice) => choice.label)
}

/** Switch provider's page: the providers as icon tabs, a search over the picked one's models, then
 *  its models in a virtualised list. It fills its drawer; a landscape phone scrolls the tabs and
 *  search away with the list, since pinned they would leave the models no room over the keyboard. */
export function SwitchProviderBody({
  client,
  sessionId,
  current,
  onDone
}: {
  client: RpcClient
  sessionId: string
  current: { agent: string | null; model: string | null } | undefined
  onDone: (target: MobileForkChatOpenTarget | null, label: string) => void
}): React.JSX.Element {
  const colors = useMobileColors()
  const colorScheme = useMobileColorScheme()
  const styles = useThemedStyles(actionBodyStylesSheet)
  const t = useMobileTranslation()
  const { isLandscapePhone } = useResponsiveLayout()
  const {
    providers,
    loading,
    error: readError,
    retry
  } = useMobileSwitchProviders(client, sessionId)
  const [picked, setPicked] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (loading) {
    return <ActionListLoading />
  }
  if (!providers || providers.length === 0) {
    return (
      <EmptyListState
        text={
          readError
            ? mobileForkActionErrorText(
                readError,
                t('fork.switchModel.loadFailed', 'Couldn’t read this computer’s providers.'),
                t
              )
            : t('fork.continueWithModel.noAgents', 'No agent on this computer can take the chat.')
        }
        onRetry={retry}
      />
    )
  }

  // The tab picked here, else the chat's own provider, else the first.
  const provider =
    providers.find((entry) => entry.agent === picked) ??
    providers.find((entry) => entry.agent === current?.agent) ??
    providers[0]!
  const currentProvider = current?.agent === provider.agent
  const searchable = provider.models.length > 0
  const matches = searchable ? nativeChatModelSearchMatcher(query) : null
  const texts = matches ? searchIndexOf(provider.models) : null
  const models = matches
    ? provider.models.filter((model) => matches(texts?.get(model.id) ?? ''))
    : provider.models
  // A provider with no list of its own offers itself, on its default model.
  const rows: (SwitchModel | null)[] = searchable ? models : [null]

  const pick = (model: SwitchModel | null) => {
    const key = `${provider.agent}:${model?.id ?? ''}`
    if (busyKey) {
      return
    }
    Keyboard.dismiss()
    setBusyKey(key)
    setError(null)
    void runMobileSwitchChatModel(client, {
      sessionId,
      agent: provider.agent,
      ...(model ? { launch: { model: model.id } } : {})
    })
      .then((result) => {
        if (result.kind === 'unmatched') {
          setError(t('fork.switchModel.unmatched', 'Could not match the selected model.'))
          return
        }
        const label = model ? `${provider.label} · ${model.label}` : provider.label
        onDone(
          result.kind === 'switched' ? { kind: 'chat', sessionId: result.sessionId } : null,
          label
        )
      })
      .catch((failure: unknown) => {
        setError(
          mobileForkActionErrorText(failure, t('fork.switchModel.failed', 'Switch failed'), t)
        )
      })
      .finally(() => setBusyKey(null))
  }

  const controls = (
    <>
      {providers.length > 1 ? (
        <MobileSegmentedControl
          segments={providers.map((entry) => ({
            value: entry.agent,
            label: entry.label,
            icon: <MobileAgentIcon agentId={entry.agent} size={20} />
          }))}
          selected={provider.agent}
          onSelect={(agent) => {
            if (agent === provider.agent) {
              return
            }
            setPicked(agent)
            // Each provider's list starts unfiltered, as the desktop picker's tabs do.
            setQuery('')
            setError(null)
          }}
          scrollWhenCrowded
          onSheet
          tabs
          largeTargets
          testIDPrefix="fork-switch-provider-"
          style={styles.providerTabs}
        />
      ) : (
        // A lone tab would be an unnamed icon; one provider is named instead.
        <SectionHeader
          title={provider.label}
          icon={<MobileAgentIcon agentId={provider.agent} size={16} />}
          first
        />
      )}
      {searchable ? (
        <MobileSearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('chat.sessionOptionPickers.searchModels', 'Search models')}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (models.length === 1 && matches) {
              pick(models[0]!)
            }
          }}
          style={styles.search}
        />
      ) : (
        <View style={styles.controlsEnd} />
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </>
  )

  // One list in every state, so a search that matches nothing never remounts the field above it.
  const listing = provider.models.length === 0 && provider.listing
  const empty = listing ? (
    <ActionListLoading />
  ) : (
    <MobileNoMatchState
      message={t('chat.sessionOptionPickers.noModelsMatch', 'No models match “{{query}}”', {
        query: query.trim()
      })}
      onClear={() => setQuery('')}
    />
  )
  const list = (
    <FlatList
      data={listing ? [] : rows}
      keyExtractor={(row) => row?.id ?? `${provider.agent}:default`}
      extraData={`${busyKey}|${colorScheme}|${current?.model}`}
      // Each row carries its share of the grouped surface, so the tabs and search can scroll above it.
      renderItem={({ item, index }) => (
        <View
          style={[
            styles.groupRow,
            index === 0 && styles.groupFirst,
            index === rows.length - 1 && styles.groupLast
          ]}
        >
          <ListRow
            title={item?.label ?? provider.label}
            selected={currentProvider && (item === null || current?.model === item.id)}
            busy={busyKey !== null}
            leading={
              busyKey === `${provider.agent}:${item?.id ?? ''}` ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : undefined
            }
            onPress={() => pick(item)}
          />
        </View>
      )}
      ItemSeparatorComponent={RowSeparator}
      ListEmptyComponent={empty}
      // Landscape phones: the tabs and search scroll away with the list instead of pinning.
      {...(isLandscapePhone ? { ListHeaderComponent: controls } : {})}
      style={isLandscapePhone ? styles.fill : styles.list}
      initialNumToRender={16}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    />
  )
  return isLandscapePhone ? (
    list
  ) : (
    <View style={styles.fill}>
      {controls}
      {list}
    </View>
  )
}

function RowSeparator(): React.JSX.Element {
  const styles = useThemedStyles(actionBodyStylesSheet)
  return (
    <View style={styles.separatorTrack}>
      <View style={styles.separator} />
    </View>
  )
}
