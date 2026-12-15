import type { Session } from 'electron'
import type { NetworkProxySettings } from '../../shared/network/network-proxy'
import { currentWillyBusinessEffect } from '../fork-assistant/willy-effect-context'

/** Desktop uses Chromium session/proxy state and user agent; headless hosts use Node/environment defaults.
 * Callers must consume or cancel response bodies: unread undici bodies can crash the process. */

export type MainHttpClient = {
  fetch(url: string, init?: RequestInit): Promise<Response>
  /** Desktop only: route one request through `proxy` instead of the app-wide proxy policy. */
  fetchThroughProxy?(
    proxy: NetworkProxySettings,
    url: string,
    init?: RequestInit
  ): Promise<Response>
  proxySession(): Session | null
  partitionSession?(partition: string): Session
}

const nodeHttpClient: MainHttpClient = {
  fetch: (url, init) => globalThis.fetch(url, init),
  proxySession: () => null
}

let current: MainHttpClient = nodeHttpClient

export function setMainHttpClient(client: MainHttpClient | null): void {
  current = client ?? nodeHttpClient
}

export function getMainHttpClient(): MainHttpClient {
  const check = currentWillyBusinessEffect()
  if (!check) {
    return current
  }
  const client = current
  const proxied = client.fetchThroughProxy?.bind(client)
  return {
    ...client,
    fetch: (url, init) => {
      check()
      return client.fetch(url, init)
    },
    ...(proxied
      ? {
          fetchThroughProxy: (proxy, url, init) => {
            check()
            return proxied(proxy, url, init)
          }
        }
      : {})
  }
}

export function requirePartitionSession(partition: string, providerLabel: string): Session {
  const client = getMainHttpClient()
  if (!client.partitionSession) {
    throw new Error(
      `${providerLabel} usage from a session cookie needs the Orca desktop app and is not available on this server`
    )
  }
  return client.partitionSession(partition)
}
