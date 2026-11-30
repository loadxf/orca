// Who may change a bot's memory (plan 9.3 part 1): the owner, from the app, changes any bot's; a bot's
// chat or agent, proven by its caller token, changes only its own bot's, and the change is recorded as
// made by that chat. Anything else is refused.
import type { ForkCaller } from './fork-caller'

export const FORK_NOT_YOUR_MEMORY = 'fork_not_your_memory'

export type ForkMemoryChanger = { kind: 'owner' } | { kind: 'bot'; sessionId: string }

export function forkMemoryChanger(caller: ForkCaller, botId: string): ForkMemoryChanger {
  if (caller.kind === 'owner') {
    return { kind: 'owner' }
  }
  if (caller.kind === 'bot' && caller.botId === botId) {
    return { kind: 'bot', sessionId: caller.sessionId }
  }
  throw new Error(
    `${FORK_NOT_YOUR_MEMORY}: a bot changes only its own memory; another bot's memory changes only from the Orca app.`
  )
}
