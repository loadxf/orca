// Plan 4.3 and 17 (A35): the parts of the assistant that run with no tools (its outside chats, the
// gather routines and the review) can run on another agent, for a provider that runs a tool without
// asking. Set only by the owner in the window; unset, they run on the assistant's own agent.
import type { BotAgent } from '../../shared/bot-types'
import { BOT_AGENTS } from '../../shared/bots/bot-record-schemas'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'

const TOOL_FREE_AGENT = 'assistant.toolFreeAgent'

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

const isBotAgent = (value: unknown): value is BotAgent =>
  BOT_AGENTS.some((agent) => agent === value)

export function readToolFreeAgent(store: ForkStore | null = activeStore()): BotAgent | null {
  const value = store?.read(TOOL_FREE_AGENT, 'agent')
  return isBotAgent(value) ? value : null
}

/** From the window only; anything but a bot agent clears it. */
export function writeToolFreeAgent(agent: unknown, store: ForkStore | null = activeStore()): void {
  if (isBotAgent(agent)) {
    store?.write(TOOL_FREE_AGENT, 'agent', agent)
  } else {
    store?.delete(TOOL_FREE_AGENT, 'agent')
  }
}
