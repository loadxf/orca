// Which computer bots' projects use (plan 6.1). Decision 29: the first version runs bots on this
// computer only, so the default can name no other yet.
import {
  LOCAL_EXECUTION_HOST_ID,
  canonicalExecutionHostId,
  type ExecutionHostId
} from '../../shared/execution-host/execution-host'
import type { ForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import { assertForkOwner } from './fork-owner-only'

const DEFAULT_COMPUTER_KIND = 'default-computer'
const DEFAULT_COMPUTER_KEY = 'default'

export const COMPUTER_NOT_AVAILABLE_FOR_BOTS = 'computer_not_available_for_bots'

function storedHostId(value: unknown): ExecutionHostId | null {
  return typeof value === 'object' && value !== null && 'hostId' in value
    ? canonicalExecutionHostId(typeof value.hostId === 'string' ? value.hostId : null)
    : null
}

/** The default computer; this one until the owner names another (and with one computer, always). */
export function readDefaultComputer(store: ForkStore): ExecutionHostId {
  return (
    storedHostId(store.read(DEFAULT_COMPUTER_KIND, DEFAULT_COMPUTER_KEY)) ?? LOCAL_EXECUTION_HOST_ID
  )
}

export function setDefaultComputer(store: ForkStore, caller: ForkCaller, computer: string): void {
  assertForkOwner(caller, 'the default computer')
  const hostId = canonicalExecutionHostId(computer)
  if (hostId !== LOCAL_EXECUTION_HOST_ID) {
    throw new Error(
      `${COMPUTER_NOT_AVAILABLE_FOR_BOTS}: bots run on this computer only in this version.`
    )
  }
  store.write(DEFAULT_COMPUTER_KIND, DEFAULT_COMPUTER_KEY, { hostId })
  notifyForkBotsChanged()
}
