import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { ArrowLeftRight, Bot as BotIcon, Check, Forward } from 'lucide-react-native'
import type { Bot } from '../../../src/shared/bot-types'
import type { BotAgent } from '../../../src/shared/bots/bot-record-schemas'
import { formatAgentTypeLabel } from '../../../src/shared/agent-status/presentation/agent-type-label'
import { getAgentSessionOptionCatalog } from '../../../src/shared/agent-session/options/agent-session-option-catalog'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { ListGroup, LIST_LEADING_INSET, SectionHeader } from '../components/list/ListGroup'
import { ListRow } from '../components/list/ListRow'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileForkChatContext } from './mobile-fork-chat-context'
import {
  fetchMobileAgentChoices,
  fetchMobileHostBots,
  runMobileFinishChat,
  runMobileHandoffChat,
  runMobileSwitchChatModel
} from './mobile-fork-chat-actions'

type ActionDrawerKind = 'switch' | 'handoff' | null

export function MobileChatSessionActionsSection({
  isWorking,
  onCloseParent
}: {
  isWorking: boolean
  onCloseParent: () => void
}): React.JSX.Element | null {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const chat = useMobileForkChatContext()
  const [finishing, setFinishing] = useState(false)
  const [drawer, setDrawer] = useState<ActionDrawerKind>(null)

  if (!chat?.client || !chat.sessionId) {
    return null
  }
  const { client, sessionId, showToast } = chat

  const handleFinish = (): void => {
    if (finishing) {
      return
    }
    setFinishing(true)
    onCloseParent()
    void runMobileFinishChat(client, sessionId)
      .then((result) => {
        if (result.outcome === 'archived') {
          showToast?.(t('fork.finishChat.archived', 'Chat finished and archived'))
        } else {
          showToast?.(
            t('fork.finishChat.stillOpen', 'Still open ({{count}})', {
              count: result.items.length
            })
          )
        }
      })
      .catch((error: unknown) => {
        showToast?.(
          error instanceof Error ? error.message : t('fork.finishChat.failed', 'Finish failed')
        )
      })
      .finally(() => setFinishing(false))
  }

  const closeAll = (): void => {
    setDrawer(null)
    onCloseParent()
  }

  return (
    <>
      <SectionHeader title={t('fork.chatActions.section', 'Chat actions')} />
      <ListGroup separatorInset={LIST_LEADING_INSET}>
        <ListRow
          title={t('fork.switchModel.menuItem', 'Switch model…')}
          leading={<ArrowLeftRight size={17} color={colors.textSecondary} />}
          accessory="chevron"
          onPress={() => setDrawer('switch')}
        />
        <ListRow
          title={t('fork.handoffBot.menuItem', 'Handoff to bot…')}
          leading={<Forward size={17} color={colors.textSecondary} />}
          accessory="chevron"
          onPress={() => setDrawer('handoff')}
        />
        {!isWorking ? (
          <ListRow
            title={
              finishing
                ? t('fork.finishChat.finishing', 'Finishing…')
                : t('fork.finishChat.action', 'Finish')
            }
            leading={
              finishing ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : (
                <Check size={17} color={colors.chatConditionDone} />
              )
            }
            disabled={finishing}
            onPress={handleFinish}
          />
        ) : null}
      </ListGroup>
      <BottomDrawer visible={drawer !== null} onClose={() => setDrawer(null)}>
        {drawer ? (
          <View style={styles.sheet}>
            <SheetHeader
              title={
                drawer === 'switch'
                  ? t('fork.switchModel.title', 'Switch model')
                  : t('fork.handoffBot.title', 'Handoff to bot')
              }
              onBack={{ label: t('common.back', 'Back'), onPress: () => setDrawer(null) }}
              trailing={{ label: t('common.done', 'Done'), onPress: closeAll }}
            />
            <MobileForkChatActionBody kind={drawer} onClose={closeAll} />
          </View>
        ) : null}
      </BottomDrawer>
    </>
  )
}

function MobileForkChatActionBody({
  kind,
  onClose
}: {
  kind: 'switch' | 'handoff'
  onClose: () => void
}): React.JSX.Element | null {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const chat = useMobileForkChatContext()
  const [agents, setAgents] = useState<BotAgent[]>([])
  const [bots, setBots] = useState<Bot[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const client = chat?.client ?? null
  const sessionId = chat?.sessionId ?? null

  useEffect(() => {
    if (!client) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    const load =
      kind === 'switch'
        ? fetchMobileAgentChoices(client).then((list) => {
            if (active) {
              setAgents(list)
            }
          })
        : fetchMobileHostBots(client).then((list) => {
            if (active) {
              setBots(list)
            }
          })
    void load.finally(() => {
      if (active) {
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [client, kind])

  if (!client || !sessionId) {
    return null
  }
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.textSecondary} />
      </View>
    )
  }

  if (kind === 'switch') {
    type SwitchEntry = { key: string; agent: BotAgent; model?: string; label: string }
    const entries: SwitchEntry[] = agents.flatMap((agent): SwitchEntry[] => {
      const models = getAgentSessionOptionCatalog(agent)?.models ?? []
      if (models.length === 0) {
        return [{ key: agent, agent, label: formatAgentTypeLabel(agent) }]
      }
      return models.map((model) => ({
        key: `${agent}:${model.id}`,
        agent,
        model: model.id,
        label: `${formatAgentTypeLabel(agent)} · ${model.label}`
      }))
    })
    return entries.length === 0 ? (
      <Text style={styles.empty}>
        {t('fork.continueWithModel.noAgents', 'No agent on this computer can take the chat.')}
      </Text>
    ) : (
      <ListGroup>
        {entries.map((entry) => (
          <ListRow
            key={entry.key}
            title={entry.label}
            disabled={busy}
            onPress={() => {
              setBusy(true)
              void runMobileSwitchChatModel(client, {
                sessionId,
                agent: entry.agent,
                ...(entry.model ? { launch: { model: entry.model } } : {})
              })
                .then((result) => {
                  if (result.kind !== 'unmatched') {
                    chat?.showToast?.(
                      t('fork.switchModel.switched', 'Switched to {{label}}', {
                        label: result.label
                      })
                    )
                    if (result.kind === 'switched') {
                      chat?.onSwitchSession?.(result.sessionId)
                    }
                    onClose()
                  }
                })
                .catch((error: unknown) => {
                  chat?.showToast?.(error instanceof Error ? error.message : 'Switch failed')
                })
                .finally(() => setBusy(false))
            }}
          />
        ))}
      </ListGroup>
    )
  }

  return bots.length === 0 ? (
    <Text style={styles.empty}>
      {t('fork.handoffBot.noBots', 'No bots are available on this computer.')}
    </Text>
  ) : (
    <ListGroup separatorInset={LIST_LEADING_INSET}>
      {bots.map((bot) => (
        <ListRow
          key={bot.id}
          title={bot.name}
          leading={<BotIcon size={17} color={colors.textSecondary} />}
          disabled={busy}
          onPress={() => {
            setBusy(true)
            void runMobileHandoffChat(client, { sessionId, targetBotId: bot.id })
              .then((result) => {
                if (result.kind === 'handed-off') {
                  chat?.showToast?.(
                    t('fork.handoffBot.handedOff', 'Handed off to {{bot}}', {
                      bot: result.botName
                    })
                  )
                  onClose()
                }
              })
              .catch((error: unknown) => {
                chat?.showToast?.(error instanceof Error ? error.message : 'Handoff failed')
              })
              .finally(() => setBusy(false))
          }}
        />
      ))}
    </ListGroup>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  sheet: {
    paddingBottom: 16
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
  }
}))
