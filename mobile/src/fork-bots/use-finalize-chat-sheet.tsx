import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { Alert } from 'react-native'
import { ActionSheetModal } from '../components/sheets/ActionSheetModal'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { mobileForkActionErrorText, runMobileFinishChat } from './mobile-fork-chat-actions'

type Target = { sessionId: string; title: string }

/**
 * A chat row's long-press sheet offering Finalize Chat, for lists whose rows have no other menu.
 * Finalize stays off the row itself, so a stray tap on a list never finalizes a chat. Its outcome
 * shows in the list's toast, or in an alert where the list has none, so it never ends unseen.
 */
export function useFinalizeChatSheet(
  client: RpcClient | null | undefined,
  onToast?: (message: string) => void
) {
  const t = useMobileTranslation()
  const tell = (message: string): void => (onToast ? onToast(message) : Alert.alert(message))
  const [target, setTarget] = useState<Target | null>(null)
  // Mounted from the first offer on, so the sheet can slide away after closing.
  const [offered, setOffered] = useState(false)
  const offer = (next: Target): void => {
    setOffered(true)
    setTarget(next)
  }
  const finalize = (sessionId: string): void => {
    if (!client) {
      return
    }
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
  }
  const sheet = offered ? (
    <ActionSheetModal
      visible={target !== null}
      title={target?.title}
      actions={
        target && client
          ? [
              {
                id: 'forkFinish',
                label: t('fork.finishChat.action', 'Finalize Chat'),
                icon: Check,
                onPress: () => finalize(target.sessionId)
              }
            ]
          : []
      }
      onClose={() => setTarget(null)}
    />
  ) : null
  return { offer, sheet }
}
