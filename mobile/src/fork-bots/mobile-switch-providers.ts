import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { BotAgent } from '../../../src/shared/bots/bot-record-schemas'
import type { AgentSessionModelCatalogResult } from '../../../src/shared/agent-session/agent-session-wire'
import { agentPickerModels } from '../../../src/shared/agent-launch/picker/agent-launch-picker-catalog'
import { keptSetupCatalog } from '../../../src/shared/agent-launch/picker/agent-launch-kept-setup-catalog'
import { isTuiAgent } from '../../../src/shared/agent-launch/catalog/tui-agent-config'
import { formatAgentTypeLabel } from '../../../src/shared/agent-status/presentation/agent-type-label'
import { callAgentSession } from '../session/native-chat/agent-session/mobile-structured-agent-session-rpc'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { fetchMobileAgentChoices, fetchMobileContinueOnlyClaude } from './mobile-fork-chat-actions'

type SwitchModel = { id: string; label: string }

export type MobileSwitchProvider = {
  agent: BotAgent
  label: string
  /** The computer's own model list for this agent; empty when it has none yet. */
  models: SwitchModel[]
  /** Its list is still being read, so an empty `models` isn't its answer yet. */
  listing: boolean
}

export type MobileSwitchProviders = {
  /** Null until the computer has named its agents for this chat. */
  providers: MobileSwitchProvider[] | null
  error: unknown
}

// Past the host's own wait for a listing (30 s), so its answer arrives rather than a timeout.
const MODEL_CATALOG_TIMEOUT_MS = 35_000
const MODEL_CATALOG_WAITS = 3
const EMPTY_LIST_RETRY_MS = 3_000
// Reopening the sheet within this reuses the last read instead of asking the computer again.
const FRESH_MS = 60_000
// Chats remembered per computer; past this the oldest is forgotten and read again if reopened.
const SESSIONS_KEPT = 32

type ClientCache = {
  agents: BotAgent[] | null
  error: unknown
  readAt: number
  /** Per chat: whether only Claude may take it, and whether the computer said so this time. */
  onlyClaude: Map<string, { only: boolean; confirmed: boolean }>
  models: Map<BotAgent, { models: SwitchModel[]; listing: boolean }>
  reads: Map<string, Promise<void>>
  listeners: Set<() => void>
  version: number
  snapshots: Map<string, { version: number; value: MobileSwitchProviders }>
}

// The phone's last read per computer, so the Switch page opens on it and refreshes behind it.
const caches = new WeakMap<RpcClient, ClientCache>()

function cacheOf(client: RpcClient): ClientCache {
  let cache = caches.get(client)
  if (!cache) {
    cache = {
      agents: null,
      error: null,
      readAt: 0,
      onlyClaude: new Map(),
      models: new Map(),
      reads: new Map(),
      listeners: new Set(),
      version: 0,
      snapshots: new Map()
    }
    caches.set(client, cache)
  }
  return cache
}

/** Sets a chat's entry as the newest, forgetting the oldest past SESSIONS_KEPT. */
function keep<V>(map: Map<string, V>, key: string, value: V): void {
  map.delete(key)
  map.set(key, value)
  for (const oldest of map.keys()) {
    if (map.size <= SESSIONS_KEPT) {
      break
    }
    map.delete(oldest)
  }
}

function changed(cache: ClientCache): void {
  cache.version += 1
  for (const listener of cache.listeners) {
    listener()
  }
}

function pickerModels(agent: BotAgent, catalog: AgentSessionModelCatalogResult): SwitchModel[] {
  return agentPickerModels(
    {
      agent,
      catalog: keptSetupCatalog(agent, catalog),
      defaultSurface: 'chat',
      coherentCatalog: true
    },
    'chat'
  )
    .filter((model) => !model.hidden)
    .map((model) => ({ id: model.id, label: model.label }))
}

/** The agent's live list, as the desktop's picker reads it: a list already saved shows at once,
 *  and a listing still running is waited for behind it. */
async function readAgentModels(client: RpcClient, cache: ClientCache, agent: BotAgent) {
  const held = () => cache.models.get(agent)?.models ?? []
  const set = (models: SwitchModel[], listing: boolean) => {
    cache.models.set(agent, { models, listing })
    changed(cache)
  }
  const read = (waitForListing: boolean) =>
    callAgentSession<AgentSessionModelCatalogResult>(
      client,
      'agentSession.modelCatalog',
      { agent, ...(waitForListing ? { waitForListing } : {}) },
      MODEL_CATALOG_TIMEOUT_MS
    ).catch(() => null)
  set(held(), true)
  let catalog = await read(false)
  for (let wait = 0; catalog?.listingInProgress; wait += 1) {
    // A listing still running never replaces a held list, but fills an empty one.
    if (held().length === 0 && catalog.origin !== 'unknown' && catalog.models.length > 0) {
      set(pickerModels(agent, catalog), true)
    }
    if (wait === MODEL_CATALOG_WAITS) {
      break
    }
    catalog = await read(true)
  }
  if (!catalog) {
    // slop-ok: an unreadable list still offers the provider, on its default model.
    set(held(), false)
    return
  }
  set(catalog.listingInProgress && held().length > 0 ? held() : pickerModels(agent, catalog), false)
}

async function readAgents(client: RpcClient, cache: ClientCache, sessionId: string) {
  const ask = () =>
    Promise.all([fetchMobileAgentChoices(client), fetchMobileContinueOnlyClaude(client, sessionId)])
  const known = cache.onlyClaude.get(sessionId)?.only
  // Reading again after an error or an empty list for this chat shows the spinner, not the old line.
  if (cache.error || visibleAgents(cache, sessionId)?.length === 0) {
    cache.error = null
    if (cache.agents?.length === 0) {
      cache.agents = null
    }
    cache.onlyClaude.delete(sessionId)
    changed(cache)
  }
  try {
    let answer = await ask()
    // A computer still starting can answer with nothing yet; a first read asks once more.
    if (answer[0].length === 0 && !cache.agents?.length) {
      await new Promise((resolve) => setTimeout(resolve, EMPTY_LIST_RETRY_MS))
      answer = await ask()
    }
    const [agents, onlyClaude] = answer
    cache.agents = agents
    // An unread limit keeps what was known, and isn't trusted as fresh.
    keep(cache.onlyClaude, sessionId, {
      only: onlyClaude ?? known ?? false,
      confirmed: onlyClaude !== null
    })
    cache.error = null
    cache.readAt = Date.now()
  } catch (error) {
    cache.error = error
  }
  changed(cache)
}

function visibleAgents(cache: ClientCache, sessionId: string): BotAgent[] | null {
  const limit = cache.onlyClaude.get(sessionId)
  if (!cache.agents || limit === undefined) {
    return null
  }
  return limit.only ? cache.agents.filter((agent) => agent === 'claude') : cache.agents
}

/** Reads this computer's providers and their models for a chat, sharing a read already running.
 *  Prefetched when the chat's model sheet opens, so Switch provider rarely waits. */
export function refreshMobileSwitchProviders(
  client: RpcClient,
  sessionId: string,
  force = false
): Promise<void> {
  const cache = cacheOf(client)
  const running = cache.reads.get(sessionId)
  if (running) {
    return running
  }
  const fresh =
    !force &&
    Date.now() - cache.readAt < FRESH_MS &&
    visibleAgents(cache, sessionId) !== null &&
    cache.onlyClaude.get(sessionId)?.confirmed === true
  if (fresh) {
    return Promise.resolve()
  }
  const read = (async () => {
    await readAgents(client, cache, sessionId)
    const agents = (visibleAgents(cache, sessionId) ?? []).filter(isTuiAgent)
    await Promise.all(
      agents.map((agent) => {
        const key = `agent:${agent}`
        const shared = cache.reads.get(key) ?? readAgentModels(client, cache, agent)
        cache.reads.set(key, shared)
        return shared.finally(() => {
          if (cache.reads.get(key) === shared) {
            cache.reads.delete(key)
          }
        })
      })
    )
  })().finally(() => cache.reads.delete(sessionId))
  cache.reads.set(sessionId, read)
  return read
}

function snapshotOf(client: RpcClient, sessionId: string): MobileSwitchProviders {
  const cache = cacheOf(client)
  const held = cache.snapshots.get(sessionId)
  if (held?.version === cache.version) {
    return held.value
  }
  const agents = visibleAgents(cache, sessionId)
  const value: MobileSwitchProviders = {
    providers:
      agents?.map((agent) => {
        const models = cache.models.get(agent)
        return {
          agent,
          label: formatAgentTypeLabel(agent),
          models: models?.models ?? [],
          listing: isTuiAgent(agent) && (models?.listing ?? true)
        }
      }) ?? null,
    error: agents ? null : cache.error
  }
  keep(cache.snapshots, sessionId, { version: cache.version, value })
  return value
}

/** Starts the read while a chat's menu or sheet is open, so Switch provider opens on its list. */
export function usePrefetchMobileSwitchProviders(
  client: RpcClient | null | undefined,
  sessionId: string | null | undefined
): void {
  useEffect(() => {
    if (client && sessionId) {
      void refreshMobileSwitchProviders(client, sessionId)
    }
  }, [client, sessionId])
}

/** The Switch provider page's providers: the last read at once, refreshed behind it. */
export function useMobileSwitchProviders(
  client: RpcClient,
  sessionId: string
): MobileSwitchProviders & { loading: boolean; retry: () => void } {
  const subscribe = useCallback(
    (listener: () => void) => {
      const cache = cacheOf(client)
      cache.listeners.add(listener)
      return () => {
        cache.listeners.delete(listener)
      }
    },
    [client]
  )
  const read = useCallback(() => snapshotOf(client, sessionId), [client, sessionId])
  const snapshot = useSyncExternalStore(subscribe, read, read)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    void refreshMobileSwitchProviders(client, sessionId, attempt > 0)
  }, [client, sessionId, attempt])
  return {
    ...snapshot,
    loading: snapshot.providers === null && !snapshot.error,
    retry: () => setAttempt((value) => value + 1)
  }
}
