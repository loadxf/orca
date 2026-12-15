import { createHash } from 'node:crypto'
import { forkBotHomeChat } from '../fork-bots/fork-session-bot'
import { readActivity, recordActivity } from './assistant-activity'
import { isAssistantOutsideChat } from './assistant-chat-kind'
import { assistantBotId } from './assistant-mark'
import { hasOutsideFormIntent } from './assistant-outside-form'

export function holdsConnectorDraft(sessionId: string, prose: string): boolean {
  const assistant = assistantBotId()
  const home = assistant ? forkBotHomeChat(assistant) : null
  return (
    isAssistantOutsideChat(sessionId, undefined, (id) => id === home) && hasOutsideFormIntent(prose)
  )
}

export function recordHeldConnectorForm(sessionId: string, prose: string): void {
  const sourceKey = `connector-form:${sessionId}:${createHash('sha256').update(prose.trim()).digest('hex')}`
  if (!readActivity().some((entry) => entry.sourceKey === sourceKey)) {
    recordActivity({
      sourceKey,
      line: `A connector response in chat ${sessionId} stayed private. Review the draft in that chat if available, or check the original thread before replying.`
    })
  }
}
