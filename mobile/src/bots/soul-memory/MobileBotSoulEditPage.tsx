// Settings › Soul › Edit, as the desktop's BotSoulEditor: SOUL.md written on the bot's computer only
// while it still holds the text this edit started from, so a change made there meanwhile is never lost.
import type { ReactNode } from 'react'
import { folderWorkspaceKey } from '../../../../src/shared/workspace/identity/workspace-scope'
import { saveMobileWorktreeFile } from '../../files/preview/mobile-worktree-file-save'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { MobileForkSavedTextPage } from '../fork-settings/MobileForkSavedTextPage'

// A file name, never translated.
const SOUL_FILE = 'SOUL.md'

export function MobileBotSoulEditPage(props: {
  client: RpcClient | null
  bot: { folderWorkspaceId: string }
  /** SOUL.md as read; the save is refused if the computer's file moved from it. */
  text: string
  online: boolean
  banner: ReactNode
  showToast: (message: string, durationMs?: number) => void
  /** Reads SOUL.md again, after a save or a refusal. */
  refresh: () => void
  onClose: () => void
}) {
  const t = useMobileTranslation()
  const save = async (next: string): Promise<boolean> => {
    if (!props.client) {
      return false
    }
    try {
      const result = await saveMobileWorktreeFile(
        props.client,
        {
          source: 'worktree',
          worktreeId: folderWorkspaceKey(props.bot.folderWorkspaceId),
          relativePath: SOUL_FILE
        },
        next,
        props.text,
        // A bot with no SOUL.md yet reads as empty; the first save makes the file.
        props.text === '' ? { allowMissing: true } : {}
      )
      if (result.status === 'saved') {
        return true
      }
      props.showToast(
        result.status === 'conflict'
          ? t(
              'bots.soul.changedOnComputer',
              'SOUL.md changed on the computer. Your text is still here; save again to replace it.'
            )
          : result.message,
        2400
      )
      return false
    } catch (error) {
      props.showToast(
        error instanceof Error && error.message
          ? error.message
          : t('bots.errors.generic', 'Something went wrong. Try again.'),
        1800
      )
      return false
    } finally {
      props.refresh()
    }
  }
  return (
    <MobileForkSavedTextPage
      title={t('bots.soul.title', 'Soul')}
      placeholder={t('bots.soul.editPlaceholder', 'Who this bot is and how it works.')}
      detail={t(
        'bots.soul.editDetail',
        'SOUL.md in the bot’s folder. The bot reads it at the start of every chat.'
      )}
      maxLength={Number.MAX_SAFE_INTEGER}
      saved={props.text}
      save={save}
      locked={!props.online}
      busy={false}
      banner={props.banner}
      onBack={props.onClose}
    />
  )
}
