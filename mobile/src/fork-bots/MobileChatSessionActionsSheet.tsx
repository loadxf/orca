import { useState } from 'react'
import { HandoffBody, SwitchProviderBody } from './MobileForkChatActionBodies'
import { ActivityIndicator, View } from 'react-native'
import { ArrowLeftRight, Check, Forward } from 'lucide-react-native'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { ListGroup, LIST_LEADING_INSET } from '../components/list/ListGroup'
import { ListRow } from '../components/list/ListRow'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { useMobileForkChatContext } from './mobile-fork-chat-context'
import { usePrefetchMobileSwitchProviders } from './mobile-switch-providers'
import {
  mobileForkActionErrorText,
  runMobileFinishChat,
  type MobileForkChatOpenTarget
} from './mobile-fork-chat-actions'

export type ActionDrawerKind = 'switch' | 'handoff' | null

export type MobileForkChatActionsProps = {
  client: RpcClient
  sessionId: string
  isWorking: boolean
  /** The chat's provider and model, marked in the Switch provider list. */
  current?: { agent: string | null; model: string | null }
  /** Closes the sheet these rows sit in. */
  onCloseParent: () => void
  /** A group with no header of its own follows, so this one keeps the gap between groups. */
  spacedBelow?: boolean
  openChat?: (target: MobileForkChatOpenTarget) => void
  showToast?: (message: string, durationMs?: number) => void
}

/** The chat's model sheet: the fork's chat actions for the open chat. */
export function MobileChatSessionActionsSection({
  isWorking,
  currentModel,
  onCloseParent,
  spacedBelow
}: {
  isWorking: boolean
  currentModel: string | null
  onCloseParent: () => void
  spacedBelow?: boolean
}): React.JSX.Element | null {
  const chat = useMobileForkChatContext()
  if (!chat?.client || !chat.sessionId) {
    return null
  }
  return (
    <MobileForkChatActions
      client={chat.client}
      sessionId={chat.sessionId}
      isWorking={isWorking}
      current={{ agent: chat.agent, model: currentModel }}
      onCloseParent={onCloseParent}
      spacedBelow={spacedBelow}
      openChat={chat.openChat}
      showToast={chat.showToast}
    />
  )
}

/** Switch provider, Handoff to bot and Finish for one chat, as the first group of a sheet. */
export function MobileForkChatActions({
  client,
  sessionId,
  isWorking,
  current,
  onCloseParent,
  spacedBelow = false,
  openChat,
  showToast
}: MobileForkChatActionsProps): React.JSX.Element {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const [finishing, setFinishing] = useState(false)
  const [drawer, setDrawer] = useState<ActionDrawerKind>(null)
  usePrefetchMobileSwitchProviders(client, sessionId)

  const handleFinish = (): void => {
    if (finishing) {
      return
    }
    setFinishing(true)
    onCloseParent()
    void runMobileFinishChat(client, sessionId)
      .then((result) => {
        showToast?.(
          result.outcome === 'archived'
            ? t('fork.finishChat.archived', 'Chat finalized and archived')
            : t('fork.finishChat.stillOpen', 'Still open ({{count}})', {
                count: result.items.length
              })
        )
      })
      .catch((error: unknown) => {
        showToast?.(
          mobileForkActionErrorText(
            error,
            t('fork.finishChat.failed', 'Couldn’t finalize the chat'),
            t
          )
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
      <ListGroup separatorInset={LIST_LEADING_INSET} style={spacedBelow ? styles.group : undefined}>
        <ListRow
          title={t('fork.switchModel.menuItem', 'Switch provider…')}
          leading={<ArrowLeftRight size={17} color={colors.textSecondary} />}
          navigates
          onPress={() => setDrawer('switch')}
        />
        <ListRow
          title={t('fork.handoffBot.menuItem', 'Handoff to bot…')}
          leading={<Forward size={17} color={colors.textSecondary} />}
          navigates
          onPress={() => setDrawer('handoff')}
        />
        {!isWorking ? (
          <ListRow
            title={
              finishing
                ? t('fork.finishChat.finishing', 'Finalizing…')
                : t('fork.finishChat.action', 'Finalize Chat')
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
      <MobileForkChatActionDrawer
        kind={drawer}
        client={client}
        sessionId={sessionId}
        current={current}
        onBack={() => setDrawer(null)}
        onClose={closeAll}
        openChat={openChat}
        showToast={showToast}
      />
    </>
  )
}

type ActionPanelProps = {
  client: RpcClient
  sessionId: string
  current?: MobileForkChatActionsProps['current']
  /** Present when another sheet sits under this one. */
  onBack?: () => void
  onClose: () => void
  openChat?: (target: MobileForkChatOpenTarget) => void
  showToast?: (message: string, durationMs?: number) => void
}

/** The Switch provider or Handoff to bot list for one chat, in its own drawer; null kind hides it. */
export function MobileForkChatActionDrawer({
  kind,
  ...panel
}: ActionPanelProps & { kind: ActionDrawerKind }): React.JSX.Element {
  return (
    <BottomDrawer visible={kind !== null} onClose={panel.onBack ?? panel.onClose}>
      {kind ? <MobileForkChatActionPanel kind={kind} {...panel} /> : null}
    </BottomDrawer>
  )
}

/** The drawer's page alone, for a sheet that swaps its own content rather than stacking drawers. */
export function MobileForkChatActionPanel({
  kind: drawer,
  client,
  sessionId,
  current,
  onBack,
  onClose: closeAll,
  openChat,
  showToast
}: ActionPanelProps & { kind: Exclude<ActionDrawerKind, null> }): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  return (
    <View style={styles.sheet}>
      <SheetHeader
        title={
          drawer === 'switch'
            ? t('fork.switchModel.title', 'Switch provider')
            : t('fork.handoffBot.title', 'Handoff to bot')
        }
        {...(onBack ? { onBack: { label: t('common.back', 'Back'), onPress: onBack } } : {})}
        trailing={{ label: t('common.done', 'Done'), onPress: closeAll }}
      />
      {drawer === 'switch' ? (
        <SwitchProviderBody
          client={client}
          sessionId={sessionId}
          current={current}
          onDone={(target, label) => {
            showToast?.(t('fork.switchModel.switched', 'Switched to {{label}}', { label }))
            closeAll()
            if (target) {
              openChat?.(target)
            }
          }}
        />
      ) : (
        <HandoffBody
          client={client}
          sessionId={sessionId}
          onDone={(target, botName) => {
            showToast?.(t('fork.handoffBot.handedOff', 'Handed off to {{bot}}', { bot: botName }))
            closeAll()
            openChat?.(target)
          }}
        />
      )}
    </View>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  // Settings' gap between groups: the model and effort rows follow with no header of their own.
  group: { marginBottom: spacing.lg },
  sheet: {
    paddingBottom: 16
  }
}))
