import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import type { AgentListRowHandlers } from '../../agents/MobileAgentListRows'
import type { HostCatalogEntry } from '../../host-catalog/host-profile'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import type { HomeBotRow } from '../bots/home-bot-rows'
import type { HomeBotOpen } from '../bots/use-home-bot-open'
import { MobileHomeProjectsPage } from '../pages/MobileHomeProjectsPage'
import { MobileHomeScheduledPage } from '../pages/MobileHomeScheduledPage'
import { MobileHomeBotsPage } from '../pages/MobileHomeBotsPage'
import type { MobileHomeData } from '../use-mobile-home-data'
import { MobileHomeArtifactsPage } from './artifacts/MobileHomeArtifactsPage'
import { MobileHomeChatsPage } from './MobileHomeChatsPage'
import { MobileHomeComputersPage } from './MobileHomeComputersPage'
import type { HomeMenuPage } from './MobileHomeMenuPage'
import { MobileHomeNeedsMePage } from './MobileHomeNeedsMePage'
import { botWaitingChat } from './needs-me'

/** The page a menu row opened, wired to Home's data and actions. */
export function MobileHomeMenuPageContent(props: {
  page: HomeMenuPage
  data: MobileHomeData
  agentHandlers: AgentListRowHandlers
  /** The home indicator's room, for a page whose own search bar sits at its foot. */
  bottomInset: number
  /** Room under a page's list: the home indicator, and the floating + when it shows. */
  pageBottom: number
  /** Absent beside the menu, where a page has nothing to go back to. */
  onBack?: () => void
  onOpenBot: (row: HomeBotRow, open?: HomeBotOpen) => void
  onNewBot?: () => void
  onNewWorkspace?: () => void
  onOpenAutomations: (hostId: string) => void
  onAutomationsHostChange: (hostId: string | null) => void
  onBotsBarHeightChange: (height: number) => void
  onProjectsBarHeightChange: (height: number) => void
  onOpenHost: (host: HostCatalogEntry) => void
  onOpenHostActions: (host: HostCatalogEntry) => void
  onPairDesktop: () => void
  onOpenTasks: (hostId: string) => void
}) {
  const { data, onBack } = props
  const openMobileSession = useOpenMobileSession()
  switch (props.page) {
    case 'needs-me':
      return (
        <MobileHomeNeedsMePage
          data={data}
          handlers={props.agentHandlers}
          bottomInset={props.pageBottom}
          // A bot here waits on the owner: open the chat that waits, else its Home Chat, where its
          // Items panel holds the items and access requests; a new chat would hide what waits.
          onOpenBot={(row) => {
            const waiting = botWaitingChat(data, row)
            if (!waiting) {
              props.onOpenBot(row, 'home')
            } else if (row.executionHost === LOCAL_EXECUTION_HOST_ID) {
              props.agentHandlers.onOpen(waiting)
            } else {
              // A relayed server's bot: its chat's reads go to that server, not the paired desktop.
              openMobileSession({
                hostId: waiting.hostId,
                worktreeId: waiting.entry.worktreeId,
                name: waiting.entry.workspaceName,
                paneKey: waiting.entry.agent.paneKey,
                standalone: true,
                executionHost: row.executionHost
              })
            }
          }}
          onBack={onBack}
        />
      )
    case 'bots':
      return (
        <MobileHomeBotsPage
          data={data}
          bottomInset={props.bottomInset}
          onBarHeightChange={props.onBotsBarHeightChange}
          onNewBot={props.onNewBot}
          onOpenBot={props.onOpenBot}
          onBack={onBack}
        />
      )
    case 'projects':
      return (
        <MobileHomeProjectsPage
          data={data}
          handlers={props.agentHandlers}
          active
          onBarHeightChange={props.onProjectsBarHeightChange}
          onNewWorkspace={props.onNewWorkspace}
          bottomInset={props.bottomInset}
          onBack={onBack}
        />
      )
    case 'scheduled':
      return (
        <MobileHomeScheduledPage
          active
          hosts={data.sortedHosts}
          connectedHosts={data.connectedHosts}
          hostStates={data.hostStates}
          bottomInset={props.pageBottom}
          onOpenAutomations={props.onOpenAutomations}
          onHostChange={props.onAutomationsHostChange}
          onBack={onBack}
        />
      )
    case 'artifacts':
      return <MobileHomeArtifactsPage data={data} bottomInset={props.pageBottom} onBack={onBack} />
    case 'computers':
      return (
        <MobileHomeComputersPage
          data={data}
          bottomInset={props.pageBottom}
          onOpenHost={props.onOpenHost}
          onOpenHostActions={props.onOpenHostActions}
          onPairDesktop={props.onPairDesktop}
          onOpenTasks={props.onOpenTasks}
          onBack={onBack}
        />
      )
    case 'chats':
      return (
        <MobileHomeChatsPage
          data={data}
          handlers={props.agentHandlers}
          bottomInset={props.pageBottom}
          onBack={onBack}
        />
      )
  }
}
