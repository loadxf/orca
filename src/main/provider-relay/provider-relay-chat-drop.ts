import {
  forgetKeptProviderRelay,
  forgetProviderRelayRunVerdict,
  keptProviderRelay,
  keptProviderRelayUnread,
  listProviderRelayInstance
} from './provider-relay-launch-inventory'
import { forgetKeptSharedToolChat } from '../runtime/agent-session/environment/shared-tool-process-callers'
import {
  providerRelayAgentShared,
  sharedProviderRelayChatDropped,
  sharedProviderRelayDropped
} from './provider-relay-shared-agents'
import { currentPlacement, type ProviderRelayRunRecord } from './provider-relay-run-liveness'

/** Retire only this chat's detached, dedicated writer before a fresh security context starts. */
export async function retireKeptProviderForFreshContext(
  record: ProviderRelayRunRecord
): Promise<'retired' | 'unread' | 'unavailable'> {
  const placement = currentPlacement(record)
  const relay = keptProviderRelay(record.sessionId)
  if (
    !relay ||
    placement?.kind !== 'relayed' ||
    placement.workload ||
    relay.info.relayId !== placement.relayId
  ) {
    return 'unavailable'
  }
  const { channel } = relay
  const { instance } = placement.daemon
  const isOwnDaemon = () => channel.client.getDaemonIdentity()?.launchNonce === instance
  if (!isOwnDaemon()) {
    return 'unavailable'
  }
  const list = () => listProviderRelayInstance(channel.client, instance, true, true)
  const before = await list()
  const info = before?.get(placement.relayId)
  if (!before || !isOwnDaemon()) {
    return 'unavailable'
  }
  if (info && !info.exit) {
    if (
      info.chatKey !== record.sessionId ||
      info.pid !== placement.agent.pid ||
      info.attached ||
      providerRelayAgentShared(info.agent) ||
      keptProviderRelay(record.sessionId) !== relay
    ) {
      return 'unavailable'
    }
    if (keptProviderRelayUnread(info)) {
      return 'unread'
    }
    try {
      await channel.close(info.relayId)
    } catch {
      return 'unavailable'
    }
    const after = await list()
    if (!after || !isOwnDaemon() || after.get(info.relayId)?.exit === null) {
      return 'unavailable'
    }
  }
  forgetKeptProviderRelay(record.sessionId, relay)
  return keptProviderRelay(record.sessionId) === undefined ? 'retired' : 'unavailable'
}

/** Ended relays found at launch are dropped once their chat cold-resumes. */
/** `keepUnread`: output no app took stays with the daemon (it expires there); a deleted chat drops it. */
export function dropListedProviderRelay(chatKey: string, keepUnread = false): void {
  if (!keepUnread) {
    forgetProviderRelayRunVerdict(chatKey)
  }
  const relay = keptProviderRelay(chatKey)
  if (!relay && !keepUnread) {
    // Its part of a shared agent, attached here or not yet, goes too.
    sharedProviderRelayChatDropped(chatKey)
  }
  if (relay) {
    // Its agent goes, so the shared-tool caller its daemon start kept for it goes too.
    forgetKeptSharedToolChat(chatKey)
    forgetKeptProviderRelay(chatKey, relay)
    const shared = sharedProviderRelayDropped(relay.info.agent)
    if (shared) {
      // Other chats still ride it: only this chat's part goes.
      shared(chatKey, relay)
    } else if (!keepUnread || !keptProviderRelayUnread(relay.info)) {
      void relay.channel.close(relay.info.relayId).catch(() => {})
    }
  }
}
