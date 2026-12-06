import { useState } from 'react'
import { HandoffBody } from './MobileForkChatActionBodies'
import { SwitchProviderBody } from './MobileSwitchProviderBody'
import { ActivityIndicator, Keyboard, View } from 'react-native'
import { Activity, ArrowLeftRight, Check, Forward } from 'lucide-react-native'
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

// The chat's model sheet shows Switch provider and Handoff to bot as its own pages, keyed apart from
// its option ids.
const ACTION_PAGES = { switch: '\u0000fork:switch', handoff: '\u0000fork:handoff' } as const

export function forkChatActionPage(kind: Exclude<ActionDrawerKind, null>): string {
  return ACTION_PAGES[kind]
}

/** Which action page a model sheet page is, or null for one of its own. */
export function forkChatActionPageKind(page: string | null | undefined): ActionDrawerKind {
  return page === ACTION_PAGES.switch ? 'switch' : page === ACTION_PAGES.handoff ? 'handoff' : null
}

/** A model sheet's action page, `shown` kept through the sheet's close so it neither empties nor
 *  shrinks while sliding away; `release` once the sheet is gone. */
export function useModelSheetActionPage(page: string | null | undefined, enabled: boolean) {
  const open = enabled ? forkChatActionPageKind(page) : null
  const [held, setHeld] = useState<ActionDrawerKind>(null)
  const closing = page == null
  if (open !== null && held !== open) {
    setHeld(open)
  } else if (open === null && !closing && held !== null) {
    setHeld(null)
  }
  return { open, shown: open ?? (closing ? held : null), release: () => setHeld(null) }
}

export type MobileForkChatActionsProps = {
  client: RpcClient
  sessionId: string
  isWorking: boolean
  /** The chat's provider and model, marked in the Switch provider list. */
  current?: { agent: string | null; model: string | null }
  /** Closes the sheet these rows sit in. */
  onCloseParent: () => void
  /** Shows a page in the sheet these rows sit in; absent, the page opens in a drawer of its own. */
  onOpenPage?: (kind: Exclude<ActionDrawerKind, null>) => void
  /** Sends the status check as the person's message; only where a composer could send it. */
  onGetStatus?: () => void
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
  onOpenPage,
  onGetStatus,
  spacedBelow
}: {
  isWorking: boolean
  currentModel: string | null
  onCloseParent: () => void
  onGetStatus?: () => void
  /** Opens Switch provider or Handoff to bot as a page of the sheet these rows sit in. */
  onOpenPage: (kind: Exclude<ActionDrawerKind, null>) => void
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
      isWorking={isWorking || chat.isWorking}
      current={{ agent: chat.agent, model: currentModel }}
      onCloseParent={onCloseParent}
      onOpenPage={onOpenPage}
      onGetStatus={onGetStatus}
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
  onOpenPage,
  onGetStatus,
  spacedBelow = false,
  openChat,
  showToast
}: MobileForkChatActionsProps): React.JSX.Element {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const [finishing, setFinishing] = useState(false)
  const [drawer, setDrawer] = useState<ActionDrawerKind>(null)
  const openPage = onOpenPage ?? setDrawer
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
        {onGetStatus ? (
          <ListRow
            title={t('fork.getStatus.menuItem', 'Get status')}
            leading={<Activity size={17} color={colors.textSecondary} />}
            onPress={() => {
              onCloseParent()
              onGetStatus()
            }}
          />
        ) : null}
        <ListRow
          title={t('fork.switchModel.menuItem', 'Switch provider…')}
          leading={<ArrowLeftRight size={17} color={colors.textSecondary} />}
          navigates
          onPress={() => openPage('switch')}
        />
        <ListRow
          title={t('fork.handoffBot.menuItem', 'Handoff to bot…')}
          leading={<Forward size={17} color={colors.textSecondary} />}
          navigates
          onPress={() => openPage('handoff')}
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
      {onOpenPage ? null : (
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
      )}
    </>
  )
}

/** The model sheet's Switch provider or Handoff to bot page, for the open chat. */
export function MobileChatSessionActionPage({
  kind,
  currentModel,
  onBack,
  onClose
}: {
  kind: Exclude<ActionDrawerKind, null>
  currentModel: string | null
  onBack: () => void
  onClose: () => void
}): React.JSX.Element | null {
  const chat = useMobileForkChatContext()
  if (!chat?.client || !chat.sessionId) {
    return null
  }
  return (
    <MobileForkChatActionPanel
      kind={kind}
      client={chat.client}
      sessionId={chat.sessionId}
      current={{ agent: chat.agent, model: currentModel }}
      onBack={onBack}
      onClose={onClose}
      openChat={chat.openChat}
      showToast={chat.showToast}
    />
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

/** The Switch provider or Handoff to bot list for one chat, in its own drawer; null kind hides it.
 *  The page stays drawn while the drawer slides away, until `onAfterClose`. */
export function MobileForkChatActionDrawer({
  kind,
  onAfterClose,
  ...panel
}: ActionPanelProps & { kind: ActionDrawerKind; onAfterClose?: () => void }): React.JSX.Element {
  const [shown, setShown] = useState<ActionDrawerKind>(kind)
  if (kind !== null && kind !== shown) {
    setShown(kind)
  }
  return (
    <BottomDrawer
      visible={kind !== null}
      onClose={panel.onBack ?? panel.onClose}
      onAfterClose={() => {
        setShown(null)
        onAfterClose?.()
      }}
      fillAvailable
      contentScrollable={false}
    >
      {shown ? <MobileForkChatActionPanel kind={shown} {...panel} /> : null}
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
        {...(onBack
          ? {
              onBack: {
                label: t('common.back', 'Back'),
                // The search's keyboard goes first, before the sheet resizes to the page under it.
                onPress: () => {
                  Keyboard.dismiss()
                  onBack()
                }
              }
            }
          : {})}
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
  // Fills the drawer, as every page of these actions does, so each opens at the same height; the
  // drawer pads its own bottom.
  sheet: { flex: 1, minHeight: 0 }
}))
