import { AsyncLocalStorage } from 'node:async_hooks'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'

const businessEffect = new AsyncLocalStorage<() => void>()

export async function runWithWillyBusinessEffect<T>(
  assertCurrent: () => void,
  run: () => Promise<T>
): Promise<T> {
  let active = true
  const check = () => {
    if (!active) {
      throw new Error('assistant_authority_expired: the operation already settled.')
    }
    assertCurrent()
  }
  try {
    return await businessEffect.run(check, run)
  } finally {
    active = false
  }
}

export function assertWillyBusinessEffectCurrent(): void {
  businessEffect.getStore()?.()
}

export function currentWillyBusinessEffect(): (() => void) | undefined {
  return businessEffect.getStore()
}

export function assertLocalWillyBusinessEffect(hostId: string): void {
  const check = currentWillyBusinessEffect()
  if (check) {
    check()
    if (hostId !== LOCAL_EXECUTION_HOST_ID) {
      throw new Error('Choose a target on this computer.')
    }
  }
}
