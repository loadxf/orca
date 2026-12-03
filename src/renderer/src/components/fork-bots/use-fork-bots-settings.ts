// The owner's fork bots settings, read from this computer's runtime and kept current with its changes.
import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { botErrorMessage } from '../bots/bot-presentation'
import type { ForkBotsSettings } from '../../../../shared/fork-bots/fork-bots-settings-types'

let settings: ForkBotsSettings | null = null
let started = false
const listeners = new Set<() => void>()

async function refresh(): Promise<void> {
  try {
    settings = await callRuntimeRpc<ForkBotsSettings>(ownBotHost().target, 'bots.fork.settings')
  } catch (error) {
    toast.error(botErrorMessage(error))
    return
  }
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!started) {
    started = true
    window.api?.forkBots?.onChanged(() => void refresh())
    void refresh()
  }
  return () => listeners.delete(listener)
}

const read = (): ForkBotsSettings | null => settings

/** The last read, outside React; null until the first read answers. */
export const currentForkBotsSettings = read

/** Null until the first read answers. */
export function useForkBotsSettings(): ForkBotsSettings | null {
  return useSyncExternalStore(subscribe, read, read)
}

/** The fork's setters refuse with `<code>: <sentence for the owner>`, such as a hierarchy loop. */
export function forkRefusalText(error: unknown): string | null {
  const match = error instanceof Error ? /^[a-z]+(?:_[a-z]+)+: (.+)$/s.exec(error.message) : null
  const text = match?.[1]
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null
}

/** Sends one owner change; the host refuses it from a bot, and a refusal shows as a toast. */
export async function writeForkBotsSetting(method: string, params: unknown): Promise<boolean> {
  try {
    await callRuntimeRpc(ownBotHost().target, method, params)
  } catch (error) {
    toast.error(forkRefusalText(error) ?? botErrorMessage(error))
    // What is shown may be what the host refused over (a bot deleted since): read it again.
    await refresh()
    return false
  }
  await refresh()
  return true
}
