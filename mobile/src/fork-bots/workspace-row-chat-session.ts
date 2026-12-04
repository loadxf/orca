import { chatPaneKeySessionId } from '../../../src/shared/agent-session/view/chat-pane-address'
import type { RuntimeWorktreeAgentRow } from '../../../src/shared/worktree/catalog/runtime-worktree-contracts'

/** The chat a workspace row's chat actions act on: the agent row pressed, else the workspace's most
 *  recently updated top-level chat; null for a row with no chat (a terminal agent or none). */
export function workspaceRowChatSessionId(
  agents:
    | readonly Pick<RuntimeWorktreeAgentRow, 'paneKey' | 'parentPaneKey' | 'updatedAt'>[]
    | undefined,
  pressedPaneKey: string | null
): string | null {
  if (pressedPaneKey) {
    return chatPaneKeySessionId(pressedPaneKey)
  }
  let latest: { sessionId: string; updatedAt: number } | null = null
  for (const agent of agents ?? []) {
    const sessionId = agent.parentPaneKey === null ? chatPaneKeySessionId(agent.paneKey) : null
    if (sessionId && (!latest || agent.updatedAt > latest.updatedAt)) {
      latest = { sessionId, updatedAt: agent.updatedAt }
    }
  }
  return latest?.sessionId ?? null
}
