import {
  chatAgentUsageSlot,
  chatUsageSummary
} from '../../../src/shared/fork-bots/chat-usage-summary'
import { ProviderRateLimitsSchema } from '../accounts/accounts-snapshot'
import { useMobileAccountsSnapshot } from '../accounts/use-mobile-accounts-snapshot'
import { useHostConnectionInputs } from '../transport/connection/client-context-connection-metrics'
import { useHostClient } from '../transport/connection/host-client-hooks'

/** The chat's provider usage on its computer, as "5h 23% · wk 41%"; null while unread or unreported. */
export function useMobileChatUsageSummary(
  hostId: string | undefined,
  agent: string | null | undefined
): string | null {
  const { client, state } = useHostClient(hostId)
  const { lastConnectedAt } = useHostConnectionInputs(hostId)
  const { snapshot } = useMobileAccountsSnapshot({
    hostId: hostId ?? '',
    client: hostId ? client : null,
    connState: state,
    lastConnectedAt
  })
  const slot = chatAgentUsageSlot(agent)
  if (!snapshot || !slot) {
    return null
  }
  // Slots past Claude and Codex are untyped in the phone's snapshot; the schema reads them.
  const parsed = ProviderRateLimitsSchema.safeParse(snapshot.rateLimits[slot])
  return parsed.success ? chatUsageSummary(parsed.data) : null
}
