import { useCallback, useState } from 'react'
import { Alert } from 'react-native'
import { ActionSheetModal, type ActionSheetAction } from '../components/sheets/ActionSheetModal'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { MobileSessionChatPanelTarget } from '../session/mobile-session-item-target'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { chatPanelActions, forkChatMenuActions } from './fork-chat-menu-actions'
import { MobileForkChatActionDrawer, type ActionDrawerKind } from './MobileChatSessionActionsSheet'
import {
  mobileForkActionErrorText,
  runMobileFinishChat,
  type MobileForkChatOpenTarget
} from './mobile-fork-chat-actions'
import { usePrefetchMobileSwitchProviders } from './mobile-switch-providers'

export type ChatOptionsChat = {
  /** Scoped to the computer or server the chat runs on. */
  client: RpcClient
  sessionId: string
  agent: string | null
  /** A turn or live workers keep it from Finalize. */
  working: boolean
  /** A worker's chat sends no Get status, as its own composer doesn't. */
  worker: boolean
  /** Opens the chat with Get status or Chat options to run there; absent where the list can't. */
  open?: (ask: MobileSessionChatPanelTarget) => void
  /** Where a Switch provider or Handoff left the conversation. */
  openChat?: (target: MobileForkChatOpenTarget) => void
}

export type ChatOptionsTarget = {
  title: string
  message?: string
  /** Null for a row with no chat of its own here (a terminal agent, an offline computer's). */
  chat: ChatOptionsChat | null
  /** The list's own actions, after the chat's. */
  more?: readonly ActionSheetAction[]
}

/** For a list whose rows are offered as they are. */
export const asChatOptionsTarget = (target: ChatOptionsTarget): ChatOptionsTarget => target

/**
 * Every chat list's long-press sheet: the chat's own actions as its options sheet offers them (Get
 * status, Chat options, Switch provider, Handoff, Finalize when it isn't working), then the list's.
 * Finalize stays off the row itself, so a stray tap never finalizes a chat. Outcomes show in the
 * list's toast, or in an alert where the list has none. `describe` reads the offered row as the
 * sheet draws, so the sheet follows the list's latest state.
 */
export function useChatOptionsSheet<Subject>(
  describe: (subject: Subject) => ChatOptionsTarget,
  onToast?: (message: string) => void
) {
  const [subject, setSubject] = useState<Subject | null>(null)
  // The last one offered, kept while its sheet or its Switch or Handoff page slides away.
  const [kept, setKept] = useState<Subject | null>(null)
  const offer = useCallback((next: Subject): void => {
    setKept(next)
    setSubject(next)
  }, [])
  const close = useCallback(() => setSubject(null), [])
  const sheet =
    kept === null ? null : (
      <ChatOptionsSheet
        subject={kept}
        describe={describe}
        open={subject !== null}
        onClose={close}
        onToast={onToast}
      />
    )
  return { offer, sheet }
}

function ChatOptionsSheet<Subject>({
  subject,
  describe,
  open: visible,
  onClose,
  onToast
}: {
  subject: Subject
  describe: (subject: Subject) => ChatOptionsTarget
  open: boolean
  onClose: () => void
  onToast?: (message: string) => void
}): React.JSX.Element {
  const t = useMobileTranslation()
  const tell = (message: string): void => (onToast ? onToast(message) : Alert.alert(message))
  const [page, setPage] = useState<{
    kind: Exclude<ActionDrawerKind, null>
    open: boolean
  } | null>(null)
  const shown = describe(subject)
  const { chat } = shown
  usePrefetchMobileSwitchProviders(
    visible ? (chat?.client ?? null) : null,
    visible ? (chat?.sessionId ?? null) : null
  )
  const finish = ({ client, sessionId }: ChatOptionsChat): void =>
    void runMobileFinishChat(client, sessionId)
      .then((result) =>
        tell(
          result.outcome === 'archived'
            ? t('fork.finishChat.archived', 'Chat finalized and archived')
            : t('fork.finishChat.stillOpen', 'Still open ({{count}})', {
                count: result.items.length
              })
        )
      )
      .catch((error: unknown) =>
        tell(
          mobileForkActionErrorText(
            error,
            t('fork.finishChat.failed', 'Couldn’t finalize the chat'),
            t
          )
        )
      )
  const open = chat?.open
  const chatActions = chat
    ? forkChatMenuActions(
        {
          ...(open ? chatPanelActions(chat.sessionId, chat.worker, open) : {}),
          onSwitchProvider: () => setPage({ kind: 'switch', open: true }),
          onHandoffToBot: () => setPage({ kind: 'handoff', open: true }),
          ...(chat.working ? {} : { onFinish: () => finish(chat) })
        },
        t,
        'after-close'
      )
    : []
  return (
    <>
      <ActionSheetModal
        visible={visible}
        title={shown.title}
        message={shown.message}
        actions={[...chatActions, ...(shown.more ?? [])]}
        onClose={onClose}
      />
      {page && chat ? (
        <MobileForkChatActionDrawer
          kind={page.open ? page.kind : null}
          client={chat.client}
          sessionId={chat.sessionId}
          current={{ agent: chat.agent, model: null }}
          onClose={() => setPage((current) => current && { ...current, open: false })}
          onAfterClose={() => setPage((current) => (current?.open ? current : null))}
          openChat={chat.openChat}
          showToast={tell}
        />
      ) : null}
    </>
  )
}
