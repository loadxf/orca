import { useEffect, useState } from 'react'
import { useMobileSwitchProviders } from './mobile-switch-providers'
import { MobileSegmentedControl } from '../components/controls/MobileSegmentedControl'
import { ActivityIndicator, Text, View } from 'react-native'
import { Bot as BotIcon } from 'lucide-react-native'
import type { Bot } from '../../../src/shared/bot-types'
import { ListGroup, LIST_LEADING_INSET, SectionHeader } from '../components/list/ListGroup'
import { ListRow } from '../components/list/ListRow'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  fetchMobileAssistantBotId,
  fetchMobileHostBots,
  mobileForkActionErrorText,
  orderBotsWithAssistant,
  runMobileHandoffChat,
  runMobileSwitchChatModel,
  type MobileForkChatOpenTarget
} from './mobile-fork-chat-actions'

/** One read per drawer open; `load` is module-level so the effect runs once per chat. */
function useHostList<T>(
  client: RpcClient,
  sessionId: string,
  load: (client: RpcClient, sessionId: string) => Promise<T[]>
): {
  items: T[]
  loading: boolean
  error: unknown
  retry: () => void
} {
  const [state, setState] = useState<{ items: T[]; loading: boolean; error: unknown }>({
    items: [],
    loading: true,
    error: null
  })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    const read = async (): Promise<T[]> => {
      const first = await load(client, sessionId)
      // A computer still starting can answer with nothing yet; the first open asks once more.
      if (first.length > 0 || attempt > 0) {
        return first
      }
      await new Promise((resolve) => setTimeout(resolve, EMPTY_LIST_RETRY_MS))
      return active ? load(client, sessionId) : first
    }
    void read().then(
      (items) => active && setState({ items, loading: false, error: null }),
      (error: unknown) => active && setState({ items: [], loading: false, error })
    )
    return () => {
      active = false
    }
  }, [client, sessionId, load, attempt])
  const retry = (): void => {
    setState({ items: [], loading: true, error: null })
    setAttempt((value) => value + 1)
  }
  return { ...state, retry }
}

const EMPTY_LIST_RETRY_MS = 3_000

/** An empty or failed list's line, with a Try again that reads the computer again. */
function EmptyListState({ text, onRetry }: { text: string; onRetry: () => void }) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  return (
    <View>
      <Text style={styles.empty}>{text}</Text>
      <ListGroup>
        <ListRow title={t('fork.chatActions.tryAgain', 'Try again')} accent onPress={onRetry} />
      </ListGroup>
    </View>
  )
}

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
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const busyLeading = (busy: boolean): React.ReactNode =>
    busy ? <ActivityIndicator size="small" color={colors.textSecondary} /> : undefined
  const {
    providers,
    loading,
    error: readError,
    retry
  } = useMobileSwitchProviders(client, sessionId)
  const [picked, setPicked] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (loading) {
    return <Loading />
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

  const pick = (model: { id: string; label: string } | null) => {
    const key = `${provider.agent}:${model?.id ?? ''}`
    if (busyKey) {
      return
    }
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

  return (
    <View>
      {providers.length > 1 ? (
        <MobileSegmentedControl
          segments={providers.map((entry) => ({ value: entry.agent, label: entry.label }))}
          selected={provider.agent}
          onSelect={(agent) => {
            setPicked(agent)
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
        <SectionHeader title={provider.label} first />
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {provider.models.length === 0 && provider.listing ? (
        <Loading />
      ) : (
        <ListGroup style={providers.length > 1 ? styles.models : undefined}>
          {provider.models.length === 0 ? (
            <ListRow
              title={provider.label}
              selected={currentProvider}
              busy={busyKey !== null}
              leading={busyLeading(busyKey === `${provider.agent}:`)}
              onPress={() => pick(null)}
            />
          ) : (
            provider.models.map((model) => (
              <ListRow
                key={model.id}
                title={model.label}
                selected={currentProvider && current?.model === model.id}
                busy={busyKey !== null}
                leading={busyLeading(busyKey === `${provider.agent}:${model.id}`)}
                onPress={() => pick(model)}
              />
            ))
          )}
        </ListGroup>
      )}
    </View>
  )
}

export function HandoffBody({
  client,
  sessionId,
  onDone
}: {
  client: RpcClient
  sessionId: string
  onDone: (target: MobileForkChatOpenTarget, botName: string) => void
}): React.JSX.Element {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const bots = useHostList<HandoffBot>(client, sessionId, loadHandoffBots)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (bots.loading) {
    return <Loading />
  }
  if (bots.items.length === 0) {
    return (
      <EmptyListState
        text={
          bots.error
            ? mobileForkActionErrorText(
                bots.error,
                t('fork.handoffBot.failed', 'Handoff failed'),
                t
              )
            : t('fork.handoffBot.noBots', 'No bots are available on this computer.')
        }
        onRetry={bots.retry}
      />
    )
  }
  return (
    <View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {/* The assistant sits in its own group, set apart from the other bots as in every bot list. */}
      {[
        bots.items.filter((entry) => entry.assistant),
        bots.items.filter((entry) => !entry.assistant)
      ]
        .filter((group) => group.length > 0)
        .map((group) => (
          <ListGroup key={group[0]!.bot.id} separatorInset={LIST_LEADING_INSET}>
            {group.map(({ bot, assistant }) => (
              <ListRow
                key={bot.id}
                title={bot.name}
                {...(assistant ? { value: t('bots.row.assistant', 'Assistant') } : {})}
                leading={
                  busyId === bot.id ? (
                    <ActivityIndicator size="small" color={colors.textSecondary} />
                  ) : (
                    <BotIcon size={17} color={colors.textSecondary} />
                  )
                }
                busy={busyId !== null}
                onPress={() => {
                  if (busyId) {
                    return
                  }
                  setBusyId(bot.id)
                  setError(null)
                  void runMobileHandoffChat(client, { sessionId, targetBotId: bot.id })
                    .then((result) => {
                      if (result.kind !== 'handed-off') {
                        setError(t('fork.handoffBot.notFound', 'Selected bot could not be found.'))
                        return
                      }
                      onDone(
                        {
                          kind: 'bot-chat',
                          sessionId: result.sessionId,
                          folderWorkspaceId: result.folderWorkspaceId
                        },
                        result.botName
                      )
                    })
                    .catch((failure: unknown) => {
                      setError(
                        mobileForkActionErrorText(
                          failure,
                          t('fork.handoffBot.failed', 'Handoff failed'),
                          t
                        )
                      )
                    })
                    .finally(() => setBusyId(null))
                }}
              />
            ))}
          </ListGroup>
        ))}
    </View>
  )
}

type HandoffBot = { bot: Bot; assistant: boolean }

async function loadHandoffBots(client: RpcClient): Promise<HandoffBot[]> {
  const [list, assistantId] = await Promise.all([
    fetchMobileHostBots(client),
    fetchMobileAssistantBotId(client)
  ])
  return orderBotsWithAssistant(list, assistantId).map((bot) => ({
    bot,
    assistant: bot.id === assistantId
  }))
}

function Loading(): React.JSX.Element {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.textSecondary} />
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  providerTabs: { marginTop: spacing.sm },
  models: { marginTop: spacing.md },
  center: {
    paddingVertical: 24,
    alignItems: 'center'
  },
  empty: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 13,
    color: colors.textMuted
  },
  error: {
    marginHorizontal: 16,
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    color: colors.chatConditionResolve
  }
}))
