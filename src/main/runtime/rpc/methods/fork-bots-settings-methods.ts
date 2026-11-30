import { ForkSetDefaultComputer } from '../../../../shared/fork-bots/fork-bots-settings-params'
import type { ForkBotsSettings } from '../../../../shared/fork-bots/fork-bots-settings-types'
import type { ProjectCatalog } from '../../../fork-bots/bot-chat-projects'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { readDefaultComputer, setDefaultComputer } from '../../../fork-bots/fork-computers'
import { getActiveForkStoreFor, type ForkStore } from '../../../fork-store/fork-store'
import { defineMethod, type RpcContext } from '../core'

function forkSettingsOf(runtime: RpcContext['runtime']): {
  store: ForkStore
  catalog: ProjectCatalog
} {
  const orcaStore = runtime.requireStore()
  const catalog: ProjectCatalog = {
    getProjects: () => orcaStore.getProjects?.() ?? [],
    getProjectHostSetups: () => orcaStore.getProjectHostSetups?.() ?? []
  }
  return { store: getActiveForkStoreFor(catalog.getProjects()), catalog }
}

/** The owner's fork bots settings (plan 6.1, 6.2). Every change refuses a bot's own session. */
export const FORK_BOTS_SETTINGS_METHODS = [
  defineMethod({
    name: 'bots.fork.settings',
    permission: 'workspace',
    params: null,
    handler: (_params, { runtime }): ForkBotsSettings => {
      const { store } = forkSettingsOf(runtime)
      return { defaultComputer: readDefaultComputer(store) }
    }
  }),
  defineMethod({
    name: 'bots.fork.setDefaultComputer',
    permission: 'settings-write',
    params: ForkSetDefaultComputer,
    handler: (params, context) => {
      setDefaultComputer(
        forkSettingsOf(context.runtime).store,
        forkCallerOf(context),
        params.computer
      )
      return { ok: true }
    }
  })
]
