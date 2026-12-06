import { Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { openAgentMessageSender } from '@/lib/agent-session/open/open-agent-message-sender'
import { selectVisibleAgentOrchestration } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import { useHostWorkerChatParent } from '@/runtime/agent-orchestration/worker-auto-close'
import { useNativeChatTabOwnerWorktreeId } from '@/components/native-chat/pane/ownership/use-native-chat-tab-owner'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { WorkerChatParent } from '../../../../shared/orchestration/workers/worker-auto-close'
import { chatPaneKeySessionId } from '../../../../shared/agent-session/view/chat-pane-address'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../../../shared/agent-session/identity/orca-session-address'
import { agentMessageSenderCanOpen } from '../../../../shared/agent-session/view/messages/agent-message-presentation'

/** Takes the composer's place in a worker's chat, which only its bot or parent agent talks to; links
 *  to the chat that started it, where the person directs the work. */
export function WorkerChatNote({
  tabId,
  target,
  sessionId,
  paneKey
}: {
  tabId: string
  target?: RuntimeClientTarget
  /** A structured chat, whose host names its parent. */
  sessionId?: string
  /** The pane its live Dispatch is shown on, whose parent this window already knows. */
  paneKey: string
}): React.JSX.Element {
  const t = useTranslate()
  const worktreeId = useNativeChatTabOwnerWorktreeId(tabId)
  const recorded = useHostWorkerChatParent(target, sessionId)
  const parentPaneKey = useAppStore(
    (s) => selectVisibleAgentOrchestration(s)[paneKey]?.parentPaneKey ?? null
  )
  const parentHandle = useAppStore(
    (s) => selectVisibleAgentOrchestration(s)[paneKey]?.parentTerminalHandle ?? null
  )
  const parent = recorded ?? liveParent(parentPaneKey, parentHandle)
  const sender = parent ? { party: parent, name: null } : null
  const open =
    sender && worktreeId && agentMessageSenderCanOpen(sender)
      ? () =>
          void openAgentMessageSender(
            { kind: 'agent', senders: [sender], orchestration: null },
            sender,
            worktreeId,
            target
          )
      : null
  return (
    <div
      data-worker-chat-note=""
      className="mx-3 mb-3 flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground"
    >
      <Workflow className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {t(
          'fork.workerChat.note',
          'This is a worker chat. To change its work, message the bot or the agent that started it.'
        )}
      </span>
      {open ? (
        <Button variant="link" size="inlineText" className="shrink-0" onClick={open}>
          {t('fork.workerChat.openParent', 'Open the chat that started it')}
        </Button>
      ) : null}
    </div>
  )
}

/** The live Dispatch's parent: a chat by its pane address, else a terminal agent by its handle. */
function liveParent(paneKey: string | null, handle: string | null): WorkerChatParent | null {
  const session = paneKey ? chatPaneKeySessionId(paneKey) : null
  if (session && isOrcaSessionId(session)) {
    return {
      address: formatOrcaSessionAddress(session),
      terminalHandle: null,
      orcaSessionId: session
    }
  }
  return handle ? { address: handle, terminalHandle: handle, orcaSessionId: null } : null
}
