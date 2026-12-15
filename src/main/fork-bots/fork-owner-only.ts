import { FORK_OWNER_ONLY, type ForkCaller } from './fork-caller'
import { willyAuthority } from '../fork-assistant/willy-owner-authority'

export { FORK_OWNER_ONLY } from './fork-caller'

/** Decision 28: project-wide settings and a bot's agent rules change only from the owner. A bot's
 *  chat or agent, or an agent that proved nothing, is refused. */
export function assertForkOwner(caller: ForkCaller, what: string): void {
  if (caller.kind !== 'owner' && !willyAuthority(caller)) {
    throw new Error(`${FORK_OWNER_ONLY}: only the owner changes ${what}, from the Orca app.`)
  }
}
