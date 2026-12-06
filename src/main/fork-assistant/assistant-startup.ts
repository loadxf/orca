// Where Orca has its window: make the assistant now if bots are on, and again whenever bots turn on.
import { readFile } from 'node:fs/promises'
import assistantPicturePath from '../../../resources/bot-avatars/assistant-orca.png?asset'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { Store } from '../persistence/loading-store/store'
import { getActiveForkStore } from '../fork-store/fork-store'
import { hostBotAgentChoices } from '../runtime/rpc/methods/bots-agent-choices'
import { ORCA_CLOUD_TEAM_POLICY_FLAGS } from '../../shared/orca-profiles/orca-cloud-team-policy'
import { onTeamFeatureBlockChanged } from '../orca-profiles/cloud-auth/active-team-capabilities'
import { ensureAssistant, type AssistantHost } from './assistant-create'
import { readCodexConfigServers } from './assistant-provider-tools'
import { setOutsideTurnsRuntime } from './assistant-outside-turns'

export function startAssistant(runtime: OrcaRuntimeService, store: Store): void {
  const host: AssistantHost = {
    bots: runtime.bots,
    newBotAgent: async () => (await hostBotAgentChoices(runtime)).defaultAgent,
    readDefaultPicture: () => readFile(assistantPicturePath)
  }
  // An unreadable fork store fails the assistant, never Orca's start: read it inside the promise.
  const ensure = (): void => {
    void Promise.resolve()
      .then(() => ensureAssistant(host, getActiveForkStore()))
      .then((bot) => {
        // Plan 8 (A37): search across chats comes on with the assistant, unless the owner ever set it.
        if (bot && store.getSettings().aiVaultSearch === undefined) {
          return runtime.setSessionSearchEnabled(true)
        }
        return undefined
      })
      .catch((error: unknown) => {
        console.error('[assistant] could not create the assistant', error)
      })
  }
  ensure()
  // Read now, so the assistant's first Codex chat already turns the owner's own servers off.
  void readCodexConfigServers()
  setOutsideTurnsRuntime(runtime)
  store.onSettingsChanged((updates) => {
    if (updates.botsEnabled === true) {
      ensure()
    }
  })
  onTeamFeatureBlockChanged(ORCA_CLOUD_TEAM_POLICY_FLAGS.bots, ensure)
}
