// Plan 5.2 (A19): a new ask is said in the chat that asked, as Orca's own status line, and to the
// owner as a banner and a phone push; the window re-reads its list of asks.
import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import { writeInChat } from '../bots/bot-chat-status-line'
import { runtimeBotOwnerNotice } from '../bots/bot-could-not-finish'
import { notifyForkBotsChanged } from '../fork-bots/fork-bots-changed'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { AskAnnouncer } from './assistant-ask-hold'
import { ASK_ANSWER_PLACE } from './assistant-ask-store'
import { takeMessage } from './assistant-limits'

export function noteAskInChat(ask: AssistantAsk, text: string): void {
  writeInChat(ask.chatSessionId ?? undefined, { kind: 'status', text }, 'assistant-ask')
}

export function runtimeAskAnnouncer(runtime: OrcaRuntimeService): AskAnnouncer {
  return (ask) => {
    noteAskInChat(
      ask,
      `Requested your approval (${ask.id}): ${ask.summary}. Answer it ${ASK_ANSWER_PLACE}.`
    )
    // Quiet hours and the daily cap hold the banner and push back; the ask still waits in the list.
    if (!takeMessage()) {
      notifyForkBotsChanged()
      return
    }
    runtimeBotOwnerNotice(runtime).notify({
      id: `assistant-ask:${ask.id}`,
      title: 'The assistant asks first',
      body: ask.summary,
      ...(ask.chatSessionId ? { paneKey: chatPaneKey(ask.chatSessionId) } : {})
    })
    notifyForkBotsChanged()
  }
}
