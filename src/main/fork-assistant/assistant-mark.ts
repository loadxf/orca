// Decision 33: which bot is the assistant. Kept in the fork's own store, not on Orca's bot record,
// so an upstream build opening this profile sees an ordinary bot.
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'

const ASSISTANT_KIND = 'assistant'
const ASSISTANT_KEY = 'bot'

type AssistantMark = { botId: string; createdAt: number }

function isAssistantMark(value: unknown): value is AssistantMark {
  return (
    typeof value === 'object' &&
    value !== null &&
    'botId' in value &&
    typeof value.botId === 'string' &&
    value.botId.length > 0
  )
}

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

export function assistantBotId(store: ForkStore | null = activeStore()): string | null {
  const value = store?.read(ASSISTANT_KIND, ASSISTANT_KEY)
  return isAssistantMark(value) ? value.botId : null
}

export function isAssistantBot(botId: string, store: ForkStore | null = activeStore()): boolean {
  return assistantBotId(store) === botId
}

export function markAssistant(store: ForkStore, botId: string): void {
  store.write(ASSISTANT_KIND, ASSISTANT_KEY, { botId, createdAt: Date.now() })
}
