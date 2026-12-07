import type { AgentListRow } from '../../agents/agent-list-rows'
import { useBottomDrawerModalHostScope } from '../../components/bottom-drawer/bottom-drawer-modal-host'
import { BottomDrawerModalHostContext } from '../../components/bottom-drawer/bottom-drawer-modal-host-scope'
import { useAgentListRowActions } from '../../agents/use-agent-list-row-actions'
import type { MobileSessionRouteParams } from '../../session/mobile-session-route'
import { useHomeBotOptions } from '../bots/use-home-bot-options'
import type { MobileHomeData } from '../use-mobile-home-data'

const NO_HOSTS: MobileHomeData['sortedHosts'] = []
const noActivity = async () => []

/**
 * A chat's or bot's long-press options in the menu drawer, shown over the chat it slid across. The
 * drawer's window hosts the sheets, as a shared drawer host does, so none presents a native modal of
 * its own over it; `back` hands the window's Back to the newest sheet. A chat one opens goes through
 * Home as the drawer leaves.
 */
export function useMenuDrawerOptionSheets(
  data: MobileHomeData | null,
  openSession: (params: MobileSessionRouteParams) => void
) {
  const host = useBottomDrawerModalHostScope(true)
  const botOptions = useHomeBotOptions(openSession)
  const chats = useAgentListRowActions(
    0,
    data?.sortedHosts ?? NO_HOSTS,
    data?.applyAgentActivity ?? noActivity,
    {
      botOptionsOf: (chat: AgentListRow) => botOptions.ofChat(data?.bots.rows ?? [], chat),
      openSession
    }
  )
  return {
    onChatOptions: chats.handlers.onLongPress,
    onBotOptions: botOptions.open,
    back: host.back,
    sheets: (
      <BottomDrawerModalHostContext.Provider value={host.scope}>
        {chats.sheet}
        {botOptions.sheet}
      </BottomDrawerModalHostContext.Provider>
    )
  }
}
