import type { BotAgent } from '../../../src/shared/bots/bot-record-schemas'
import type { AgentSessionModelCatalogResult } from '../../../src/shared/agent-session/agent-session-wire'
import { agentPickerModels } from '../../../src/shared/agent-launch/picker/agent-launch-picker-catalog'
import { keptSetupCatalog } from '../../../src/shared/agent-launch/picker/agent-launch-kept-setup-catalog'
import { isTuiAgent } from '../../../src/shared/agent-launch/catalog/tui-agent-config'
import { formatAgentTypeLabel } from '../../../src/shared/agent-status/presentation/agent-type-label'
import { callAgentSession } from '../session/native-chat/agent-session/mobile-structured-agent-session-rpc'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { fetchMobileAgentChoices, fetchMobileContinueOnlyClaude } from './mobile-fork-chat-actions'

export type MobileSwitchProvider = {
  agent: BotAgent
  label: string
  /** The computer's own model list for this agent; empty when it has none saved yet. */
  models: { id: string; label: string }[]
}

// Past the host's own wait for a listing (30 s), so its answer arrives rather than a timeout.
const MODEL_CATALOG_TIMEOUT_MS = 35_000
const MODEL_CATALOG_WAITS = 3

/** The agent's live list, as the desktop's picker reads it: a saved list can still be the
 *  built-in seed, so a listing still running is waited for. */
async function readLiveModelCatalog(
  client: RpcClient,
  agent: string
): Promise<AgentSessionModelCatalogResult> {
  const read = (waitForListing: boolean) =>
    callAgentSession<AgentSessionModelCatalogResult>(
      client,
      'agentSession.modelCatalog',
      { agent, ...(waitForListing ? { waitForListing } : {}) },
      MODEL_CATALOG_TIMEOUT_MS
    )
  let catalog = await read(false)
  for (let wait = 0; catalog.listingInProgress && wait < MODEL_CATALOG_WAITS; wait += 1) {
    catalog = await read(true)
  }
  return catalog
}

/** The providers this computer can run, each with the models its saved lists name, as the
 *  desktop's model picker reads them. */
export async function fetchMobileSwitchProviders(
  client: RpcClient,
  sessionId: string
): Promise<MobileSwitchProvider[]> {
  const [choices, onlyClaude] = await Promise.all([
    fetchMobileAgentChoices(client),
    fetchMobileContinueOnlyClaude(client, sessionId)
  ])
  const agents = onlyClaude ? choices.filter((agent) => agent === 'claude') : choices
  return Promise.all(
    agents.map(async (agent): Promise<MobileSwitchProvider> => {
      const label = formatAgentTypeLabel(agent)
      if (!isTuiAgent(agent)) {
        return { agent, label, models: [] }
      }
      // slop-ok: an unreadable list still offers the provider, on its default model.
      const catalog = await readLiveModelCatalog(client, agent).catch(() => null)
      if (!catalog) {
        return { agent, label, models: [] }
      }
      const models = agentPickerModels(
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
      return { agent, label, models }
    })
  )
}
