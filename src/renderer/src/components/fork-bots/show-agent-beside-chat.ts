// "Show beside chat" on an agent row under a bot chat (plan 11): finds the agent's own chat and opens
// the bot chat with it in a side panel. An agent with no chat (a terminal agent), or whose chat cannot
// be told for certain, opens as a click does.
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { botTarget } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { structuredAgentSessionTargetForTab } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'
import type { OrchestrationPartyLocationResult } from '../../../../shared/orchestration/orchestration-caller-status'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { chatPaneKeySessionId } from '../../../../shared/agent-session/view/chat-pane-address'
import { showBesideChat } from './fork-beside-chat-store'

export type BesideAgentSource = {
  title: string
  dispatchId?: string
  worktreeId?: string
  /** The row's own pane: a chat's pane key names its chat. */
  paneKey?: string
  agent?: string
  /** What a click on the row does; offered in the panel and used when there is no chat to show. */
  openInWorkspace: (() => void) | undefined
}

/** Only an open chat of the bot's has a tab to show the panel in. */
export function botChatTakesBesidePanel(chat: BotChatTreeChat): boolean {
  return !chat.closed && !chat.run
}

function chatTabOf(sessionId: string, worktreeId: string | null): Tab | undefined {
  const byWorktree = useAppStore.getState().unifiedTabsByWorktree
  const isChat = (tab: Tab): boolean =>
    tab.contentType === 'agent-session' && tab.entityId === sessionId
  return (
    (worktreeId ? byWorktree[worktreeId]?.find(isChat) : undefined) ??
    Object.values(byWorktree).flat().find(isChat)
  )
}

/** The agent's chat session: its Dispatch's chat, else the chat its own pane key names. */
async function locateAgentChat(
  bot: Bot,
  source: BesideAgentSource
): Promise<{ sessionId: string; worktreeId: string | null } | null> {
  if (source.dispatchId) {
    const result = await callRuntimeRpc<OrchestrationPartyLocationResult>(
      botTarget(bot),
      'orchestration.partyLocation',
      { address: `dispatch:${source.dispatchId}` }
    )
    const location = result.location
    return location?.kind === 'chat'
      ? { sessionId: location.sessionId, worktreeId: location.worktreeId }
      : null
  }
  // Any other chat in its workspace may be someone else's, so only the row's own pane counts.
  const sessionId = source.paneKey ? chatPaneKeySessionId(source.paneKey) : null
  return sessionId ? { sessionId, worktreeId: source.worktreeId ?? null } : null
}

/** `openChat`: the chat row's own open, which brings the bot chat's tab to the front. */
export async function showAgentBesideChat(
  bot: Bot,
  chat: BotChatTreeChat,
  openChat: () => void,
  source: BesideAgentSource
): Promise<void> {
  let located: Awaited<ReturnType<typeof locateAgentChat>> = null
  try {
    located = await locateAgentChat(bot, source)
  } catch (error) {
    console.warn('[fork-beside-chat] locating the agent chat failed', error)
  }
  const tab = located ? chatTabOf(located.sessionId, located.worktreeId) : undefined
  const agent = tab?.agentSessionAgent ?? source.agent
  if (!located || !agent) {
    toast.info(
      translate(
        'fork.bots.beside.noChat',
        '{{name}} has no chat to show beside this one, so it opens in its workspace.',
        { name: source.title }
      )
    )
    source.openInWorkspace?.()
    return
  }
  const target =
    (tab && structuredAgentSessionTargetForTab(useAppStore.getState(), tab)) ?? botTarget(bot)
  showBesideChat([chat.chatId, ...(chat.liveSessionId ? [chat.liveSessionId] : [])], {
    sessionId: located.sessionId,
    tabId: tab?.id ?? null,
    agent,
    title: source.title,
    target,
    openInWorkspace: source.openInWorkspace
  })
  openChat()
}
