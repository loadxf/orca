import { Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { AgentHibernationGate } from '../lib/agent-session/hibernation/AgentHibernationGate'
import { AiVaultTabTitleSyncGate } from '../lib/agent-session/history/title-sync/AiVaultTabTitleSyncGate'
import { TerminalSessionNameSyncGate } from '../lib/agent-session/history/session-names/TerminalSessionNameSyncGate'
import { WorkspacePortScanner } from '../components/ports/WorkspacePortScanner'
import { SavedHostScopeWidenGate } from '../components/sidebar/worktree-list/listing/SavedHostScopeWidenGate'
import { MacosTccPromptNoticeHost } from '../hooks/MacosTccPromptNoticeHost'
import { RemoteHostBrowserControlNoticeHost } from '../components/browser-pane/remote-host-control/RemoteHostBrowserControlNoticeHost'
import { useAppStore } from '../store/index'
import { ActiveWorkspaceSyncGate } from './ActiveWorkspaceSyncGate'
import { StructuredAgentSessionAttentionBridge } from '../components/native-chat/session/attention/StructuredAgentSessionAttentionBridge'
import { StructuredAgentSessionStatusBridge } from '../components/native-chat/session/status/StructuredAgentSessionStatusBridge'
import { ActivityWorkerApprovalsWatch } from '../components/activity/approvals/activity-worker-approvals'
import { NativeChatVisualGuestThemePublisher } from '../components/native-chat/media/visuals/NativeChatVisualGuestThemePublisher'
import { usePairedMobileDevices } from '../components/mobile/paired-mobile-devices'
import { LocalCredentialEnrollmentPrompt } from '../components/settings/LocalCredentialEnrollmentPrompt'

function hasAnyKey(record: Readonly<Record<string, unknown>>): boolean {
  for (const _key in record) {
    return true
  }
  return false
}

const DashboardPopoutBridge = lazy(
  () => import('../components/dashboard/popout-bridge/DashboardPopoutBridge')
)
const AgentListVerdictPublisher = lazy(
  () => import('../components/activity/paired-clients/agent-list-verdict-publisher')
)

/** Isolate high-churn subscriptions from App rendering; services outlive their consuming surfaces. */
export function AppBackgroundServices(): React.JSX.Element {
  const workspaceSessionReady = useAppStore((s) => s.workspaceSessionReady)
  const dashboardPopoutEnabled = useAppStore(
    (s) => s.settings?.experimentalAgentDashboardPopout === true
  )
  const canPublishAgentList = Boolean(window.api.agentStatus?.publishListVerdicts)
  // The list builds on every agent update, so only a desktop with a paired phone pays for it.
  const { hasPairedDevice } = usePairedMobileDevices({ enabled: canPublishAgentList })
  const publishAgentList = canPublishAgentList && hasPairedDevice
  // Without a phone it runs only while the runtime lists a dispatched worker (an O(1) check per store
  // write), to keep chats whose workers still run or ask from reading done; else it builds nothing.
  const hasWorkerLineage = useAppStore(
    (s) =>
      hasAnyKey(s.runtimeAgentOrchestrationByPaneKey) || hasAnyKey(s.remoteAgentOrchestrationByHost)
  )
  return (
    <>
      <LocalCredentialEnrollmentPrompt />
      <NativeChatVisualGuestThemePublisher />
      <WorkspacePortScanner enabled={workspaceSessionReady} />
      <ActiveWorkspaceSyncGate />
      {/* Keep permission notices available across app surfaces. */}
      <MacosTccPromptNoticeHost />
      <RemoteHostBrowserControlNoticeHost />
      {/* Keep agent-status retention subscriptions out of the App render tree. */}
      <AiVaultTabTitleSyncGate />
      <TerminalSessionNameSyncGate />
      <SavedHostScopeWidenGate />
      {dashboardPopoutEnabled ? (
        <Suspense fallback={null}>
          <DashboardPopoutBridge />
        </Suspense>
      ) : null}
      <AgentHibernationGate />
      {/* Paired phones list agents with the desktop Agents list's verdicts; web clients have no host to tell. */}
      {publishAgentList || hasWorkerLineage ? (
        <Suspense fallback={null}>
          <AgentListVerdictPublisher publish={publishAgentList} />
        </Suspense>
      ) : null}
      <StructuredAgentSessionStatusBridge />
      <ActivityWorkerApprovalsWatch />
      {/* Background chats have no mounted pane but still need completion attention. */}
      <StructuredAgentSessionAttentionBridge />
    </>
  )
}
