import { useState } from 'react'
import type React from 'react'
import { useAppStore } from '@/store'
import { getStructuredAgentSessionTabsByPaneKey } from '@/components/native-chat/session/status/structured-agent-session-tabs'
import { structuredAgentSessionTargetForTab } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { selectVisibleAgentOrchestration } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import { useHostWorkerChat } from '@/runtime/agent-orchestration/worker-auto-close'
import type { ForkChatActionDialogKind } from '@/components/fork-bots/ChatSessionActionsMenu'
import {
  ForkChatRowDialogHost,
  ForkChatRowMenuItems,
  type ForkChatRowDialog
} from '@/components/fork-bots/ForkChatRowMenuItems'
import {
  chatPaneAddressTabId,
  chatPaneKey
} from '../../../../../../shared/agent-session/view/chat-pane-address'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { activateWorktreeAgentPane } from '../../workspace-card/activity/use-worktree-agent-activation'
import type { AgentRowChat } from './worktree-context-menu-policy'

/** The host a listed chat runs on, read as the menu opens; null for a chat this window has no tab of. */
export function agentRowChatTarget(sessionId: string): RuntimeClientTarget | null {
  const state = useAppStore.getState()
  const tab = getStructuredAgentSessionTabsByPaneKey(state.unifiedTabsByWorktree).get(
    chatPaneKey(sessionId)
  )
  return tab ? structuredAgentSessionTargetForTab(state, tab) : null
}

/**
 * A workspace card's menu, opened from a chat's agent row: that chat's own actions, as a bot chat's
 * row offers them, and the Switch or Handoff dialog they open, which outlives the menu.
 */
export function useWorktreeAgentRowChatMenu(
  worktreeId: string,
  chat: AgentRowChat | null
): { items: React.ReactNode; dialog: React.ReactNode } {
  const [dialog, setDialog] = useState<{
    kind: ForkChatActionDialogKind
    chat: AgentRowChat
    target: RuntimeClientTarget
  } | null>(null)
  const target = chat ? agentRowChatTarget(chat.sessionId) : null
  return {
    items:
      chat && target ? (
        <AgentRowChatItems
          worktreeId={worktreeId}
          chat={chat}
          target={target}
          onDialog={(kind) => setDialog({ kind, chat, target })}
        />
      ) : null,
    dialog: dialog ? (
      <ForkChatRowDialogHost
        dialog={dialog.kind}
        sessionId={dialog.chat.sessionId}
        target={dialog.target}
        agent={dialog.chat.agent}
        worktreeId={worktreeId}
        onClose={() => setDialog(null)}
      />
    ) : null
  }
}

function AgentRowChatItems({
  worktreeId,
  chat,
  target,
  onDialog
}: {
  worktreeId: string
  chat: AgentRowChat
  target: RuntimeClientTarget
  onDialog: (dialog: ForkChatRowDialog) => void
}): React.JSX.Element {
  const paneKey = chatPaneKey(chat.sessionId)
  // As the chat itself decides: a worker's chat has no composer to ask in.
  const liveWorker = useAppStore((s) => selectVisibleAgentOrchestration(s)[paneKey] !== undefined)
  const worker = useHostWorkerChat(target, chat.sessionId) || liveWorker
  return (
    <ForkChatRowMenuItems
      kind="dropdown"
      sessionId={chat.sessionId}
      worker={worker}
      open={() =>
        activateWorktreeAgentPane(
          worktreeId,
          chatPaneAddressTabId(chat.sessionId),
          paneKey,
          undefined,
          {
            revealInSidebar: false
          }
        )
      }
      onDialog={onDialog}
    />
  )
}
