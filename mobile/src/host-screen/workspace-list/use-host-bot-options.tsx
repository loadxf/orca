import { useCallback, useState } from 'react'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import { folderIdOfSelector } from '../../../../src/shared/workspace/identity/workspace-scope'
import type { MobileBotRowFacts } from '../../bots/host-bot-row-facts'
import { botHomeWorktreeId } from '../../bots/host-bots-read'
import {
  MobileBotOptionsSheet,
  type BotHomeOpener,
  type BotOptionsTarget
} from '../../bots/MobileBotOptionsSheet'
import { triggerMediumImpact } from '../../platform/haptics/haptics'
import type { Worktree } from '../../worktree/workspace-list/workspace-list-types'
import type { HostScreenController } from '../use-host-screen-controller'

/** A computer page's bot rows' long-press options. They open the bot's home the way the page's own
 *  rows do, in the page, so they work where the page is the host-served web shell. */
export function useHostBotOptions(
  controller: Pick<HostScreenController, 'client' | 'connState' | 'hostId' | 'state' | 'actions'>
) {
  const { client, connState, hostId } = controller
  const { hostName, setActionError } = controller.state
  const { openWorktreeSession } = controller.actions
  const [target, setTarget] = useState<BotOptionsTarget | null>(null)
  const open = useCallback(
    (item: Worktree, facts: MobileBotRowFacts) => {
      const folderWorkspaceId = folderIdOfSelector(item.worktreeId)
      if (!hostId || !folderWorkspaceId) {
        return
      }
      triggerMediumImpact()
      setTarget({
        bot: { id: facts.botId, name: item.displayName, folderWorkspaceId, paused: facts.paused },
        pairedHostId: hostId,
        executionHost: facts.host?.id ?? LOCAL_EXECUTION_HOST_ID,
        hostLabel: facts.host?.label ?? hostName ?? '',
        // A relayed server that is down (its word set) can't be reached through a connected computer.
        paired: client && connState === 'connected' && !facts.host?.word ? client : null
      })
    },
    [client, connState, hostId, hostName]
  )
  const openHome = useCallback<BotHomeOpener>(
    // From the bot the open was for, not the latest long press, which may be another's.
    (opened, request) =>
      openWorktreeSession(
        {
          worktreeId: botHomeWorktreeId(opened.bot),
          hostId: opened.executionHost,
          displayName: opened.bot.name,
          repo: ''
        },
        request.paneKey,
        request.botItem
      ),
    [openWorktreeSession]
  )
  const sheet = (
    <MobileBotOptionsSheet
      target={target}
      onClose={() => setTarget(null)}
      openHome={openHome}
      // The page's toast: an alert does nothing in the web shell.
      reportError={setActionError}
    />
  )
  return { open, sheet }
}
