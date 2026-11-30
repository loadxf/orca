import {
  ForkSetBotAgentRules,
  ForkSetBotSkill,
  ForkSetBotProject,
  ForkSetBotReportsTo,
  ForkSetDefaultComputer,
  ForkSetProjectBots,
  ForkSetProjectComputer,
  ForkSetProjectInstructions,
  ForkSetProjectLeader,
  ForkSetProjectReportsTo
} from '../../../../shared/fork-bots/fork-bots-settings-params'
import type { ForkBotsSettings } from '../../../../shared/fork-bots/fork-bots-settings-types'
import {
  setBotProject,
  setProjectBots,
  type ForkBotsHost
} from '../../../fork-bots/fork-project-bots'
import { setProjectInstructions } from '../../../fork-bots/fork-project-instructions'
import {
  setBotReportsTo,
  setProjectLeader,
  setProjectReportsTo
} from '../../../fork-bots/fork-project-hierarchy'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { setBotAgentRules } from '../../../fork-bots/fork-bot-agent-rules'
import { setBotSkill } from '../../../fork-bots/fork-bot-skill-switches'
import { relinkBotSkills } from '../../../bots/bot-skill-projects'
import { setDefaultComputer, setProjectComputer } from '../../../fork-bots/fork-computers'
import { readForkBotsSettings } from '../../../fork-bots/fork-bots-settings'
import { getActiveForkStoreFor, type ForkStore } from '../../../fork-store/fork-store'
import { defineMethod, type RpcContext } from '../core'

/** The fork store and this computer's projects and bots, as a call's runtime has them. */
export function forkSettingsOf(runtime: RpcContext['runtime']): {
  store: ForkStore
  catalog: ForkBotsHost
} {
  const orcaStore = runtime.requireStore()
  const catalog: ForkBotsHost = {
    getProjects: () => orcaStore.getProjects?.() ?? [],
    getProjectHostSetups: () => orcaStore.getProjectHostSetups?.() ?? [],
    getBots: () => orcaStore.getBots?.() ?? []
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
      const { store, catalog } = forkSettingsOf(runtime)
      return readForkBotsSettings(store, catalog)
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
  }),
  defineMethod({
    name: 'bots.fork.setProjectComputer',
    permission: 'settings-write',
    params: ForkSetProjectComputer,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setProjectComputer(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setProjectBots',
    permission: 'settings-write',
    params: ForkSetProjectBots,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setProjectBots(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setProjectInstructions',
    permission: 'settings-write',
    params: ForkSetProjectInstructions,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setProjectInstructions(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setBotProject',
    permission: 'settings-write',
    params: ForkSetBotProject,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setBotProject(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setProjectLeader',
    permission: 'settings-write',
    params: ForkSetProjectLeader,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setProjectLeader(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setProjectReportsTo',
    permission: 'settings-write',
    params: ForkSetProjectReportsTo,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setProjectReportsTo(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setBotReportsTo',
    permission: 'settings-write',
    params: ForkSetBotReportsTo,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setBotReportsTo(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setBotAgentRules',
    permission: 'settings-write',
    params: ForkSetBotAgentRules,
    handler: (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setBotAgentRules(store, catalog, forkCallerOf(context), params)
      return { ok: true }
    }
  }),
  defineMethod({
    name: 'bots.fork.setBotSkill',
    permission: 'settings-write',
    params: ForkSetBotSkill,
    handler: async (params, context) => {
      const { store, catalog } = forkSettingsOf(context.runtime)
      setBotSkill(store, catalog, forkCallerOf(context), params)
      const bot = context.runtime.bots.list().find((entry) => entry.id === params.botId)
      if (bot) {
        // Its open chats load the change before their next turn, as linking a project does.
        await relinkBotSkills(bot, context.runtime.listRepos())
      }
      return { ok: true }
    }
  })
]
