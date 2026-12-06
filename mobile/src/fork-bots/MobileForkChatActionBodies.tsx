import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Bot as BotIcon } from 'lucide-react-native'
import type { Bot } from '../../../src/shared/bot-types'
import { ListGroup, LIST_LEADING_INSET, LIST_ROW_PADDING } from '../components/list/ListGroup'
import { ListRow } from '../components/list/ListRow'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { radii, spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  fetchMobileAssistantBotId,
  fetchMobileHostBots,
  mobileForkActionErrorText,
  orderBotsWithAssistant,
  runMobileHandoffChat,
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
export function EmptyListState({ text, onRetry }: { text: string; onRetry: () => void }) {
  const styles = useThemedStyles(actionBodyStylesSheet)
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

/** Handoff to bot's page: every bot as one grouped list, the assistant first and marked. */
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
  const styles = useThemedStyles(actionBodyStylesSheet)
  const t = useMobileTranslation()
  const bots = useHostList<HandoffBot>(client, sessionId, loadHandoffBots)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (bots.loading) {
    return <ActionListLoading />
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
    <View style={styles.fill}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <ScrollView style={[styles.list, styles.pageTop]} showsVerticalScrollIndicator={false}>
        <ListGroup separatorInset={LIST_LEADING_INSET}>
          {bots.items.map(({ bot, assistant }) => (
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
      </ScrollView>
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

export function ActionListLoading(): React.JSX.Element {
  const colors = useMobileColors()
  const styles = useThemedStyles(actionBodyStylesSheet)
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.textSecondary} />
    </View>
  )
}

export const actionBodyStylesSheet = themedStyleSheet((colors) => ({
  // The page fills its drawer; the list takes what is left under the pinned controls and scrolls.
  fill: { flex: 1, minHeight: 0 },
  list: { flexGrow: 0, flexShrink: 1 },
  pageTop: { marginTop: spacing.sm },
  providerTabs: { marginTop: spacing.sm },
  search: { marginTop: spacing.md, marginBottom: spacing.md },
  // Where the search would end, for a provider with nothing to search.
  controlsEnd: { height: spacing.md },
  // ListGroup's surface and hairlines, drawn per row of a virtualised list.
  groupRow: { backgroundColor: colors.sheetGroup, overflow: 'hidden' },
  groupFirst: { borderTopLeftRadius: radii.surface, borderTopRightRadius: radii.surface },
  groupLast: { borderBottomLeftRadius: radii.surface, borderBottomRightRadius: radii.surface },
  separatorTrack: { backgroundColor: colors.sheetGroup },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.separator,
    marginLeft: LIST_ROW_PADDING
  },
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
    marginBottom: spacing.sm,
    fontSize: 13,
    lineHeight: 18,
    color: colors.chatConditionResolve
  }
}))
