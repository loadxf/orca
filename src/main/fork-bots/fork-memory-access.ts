// Who may change a bot's memory (plan 9.3 part 1): the owner, from the app, changes any bot's; a bot's
// chat or agent, proven by its caller token, changes only its own bot's (an agent only while the bot
// shares its memory with the agents it starts, as for opening its home), and the change is recorded
// as made by that chat. Anything else is refused.
import { getActiveForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { readBotMemoryAgentsOn } from './fork-memory-sharing'
import { willyAuthority } from '../fork-assistant/willy-owner-authority'

export const FORK_NOT_YOUR_MEMORY = 'fork_not_your_memory'

export type ForkMemoryChanger = { kind: 'owner' } | { kind: 'bot'; sessionId: string }

export function forkMemoryChanger(
  caller: ForkCaller,
  botId: string,
  agentsOn: (botId: string) => boolean = (id) => readBotMemoryAgentsOn(getActiveForkStore(), id)
): ForkMemoryChanger {
  if (caller.kind === 'owner') {
    return { kind: 'owner' }
  }
  if (
    caller.kind === 'bot' &&
    (willyAuthority(caller, 'bots.memory.edit') ||
      willyAuthority(caller, 'bots.memory.forget') ||
      willyAuthority(caller, 'bots.memory.undo') ||
      willyAuthority(caller, 'bots.tidyUp.undo') ||
      (caller.botId === botId && (!caller.agent || agentsOn(botId))))
  ) {
    return { kind: 'bot', sessionId: caller.sessionId }
  }
  throw new Error(
    `${FORK_NOT_YOUR_MEMORY}: a bot changes only its own memory (an agent it starts, only while it shares its memory with its agents); another bot's memory changes only from the Orca app.`
  )
}
