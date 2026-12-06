// The owner's per-bot settings the desktop's bot Settings changes (ForkBotAgentSettings): memory sharing,
// projects, agent rules, linked-project skill switches and plugin switches, written on the bot's host.
import * as z from 'zod'
import type { RpcMethodName } from '../../../../src/shared/rpc-contract/rpc-params-catalog.generated'
import type { RpcSendParams } from '../../../../src/shared/rpc-contract/rpc-send-params'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../transport/rpc/rpc-operation-result-reader'

const sharingSchema = z.looseObject({
  mode: z.enum(['all', 'chosen', 'project', 'none']),
  bots: z.array(z.string()),
  projects: z.array(z.string())
})

// The fields of the shared ForkBotsSettings the phone's pages show; the rest is the desktop's.
const forkBotsSettingsSchema = z.looseObject({
  defaultComputer: z.string(),
  projects: z.record(
    z.string(),
    z.looseObject({
      computer: z.string().nullable(),
      botIds: z.array(z.string()),
      leaderBotId: z.string().nullable(),
      reportsTo: z.record(z.string(), z.string().nullable()),
      instructions: z.string()
    })
  ),
  botReportsTo: z.record(z.string(), z.string()),
  botAgentRules: z.record(z.string(), z.string()),
  botSkillsOff: z.record(
    z.string(),
    z.array(z.looseObject({ repoId: z.string(), skill: z.string() }))
  ),
  botClaudePlugins: z.record(z.string(), z.record(z.string(), z.boolean())),
  botCodexPluginsOff: z.array(z.string()),
  botMemorySharing: z.record(z.string(), sharingSchema),
  botMemoryAgentsOff: z.array(z.string()),
  assistantBotId: z.string().nullable()
})

export type PhoneForkBotsSettings = z.output<typeof forkBotsSettingsSchema>

const claudePluginsSchema = z.looseObject({
  plugins: z.array(
    z.looseObject({
      id: z.string(),
      name: z.string(),
      marketplace: z.string(),
      enabled: z.boolean()
    })
  )
})

export type PhoneClaudePlugin = z.output<typeof claudePluginsSchema>['plugins'][number]

export const forkBotsSettingsRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.fork.settings-for-bot-settings',
    method: 'bots.fork.settings',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('fork-bots-settings', forkBotsSettingsSchema)
  })
)

export const forkClaudePluginsRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.fork.claude-plugins',
    method: 'bots.fork.claudePlugins',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('claude-plugins', claudePluginsSchema)
  })
)

type ForkBotSettingMethod = Extract<
  RpcMethodName,
  | 'bots.fork.setBotAgentRules'
  | 'bots.fork.setBotSkill'
  | 'bots.fork.setBotClaudePlugin'
  | 'bots.fork.setBotCodexPlugins'
  | 'bots.fork.setBotMemorySharing'
  | 'bots.fork.setBotMemoryAgents'
  | 'bots.fork.setBotProject'
  | 'bots.fork.setBotReportsTo'
  | 'bots.fork.setDefaultComputer'
  | 'bots.fork.setProjectBots'
  | 'bots.fork.setProjectComputer'
  | 'bots.fork.setProjectInstructions'
  | 'bots.fork.setProjectLeader'
  | 'bots.fork.setProjectMemorySharing'
  | 'bots.fork.setProjectReportsTo'
>

/** One owner change the phone sends; the host answers `{ ok: true }` or refuses with `<code>: <sentence>`. */
export type ForkBotSettingChange<Method extends ForkBotSettingMethod = ForkBotSettingMethod> = {
  method: Method
  params: RpcSendParams<Method>
}

function forkSettingWrite<Method extends ForkBotSettingMethod>(method: Method) {
  const operation = bindDeferredRpcOperation(
    defineRpcOperation({
      name: method,
      method,
      acceptance: 'require-result-or-throw-message',
      barrier: 'after-caller-barrier',
      read: rpcResultVariant('fork-setting-written', z.unknown())
    })
  )
  return async (client: RpcClient, params: RpcSendParams<Method>): Promise<void> => {
    operation.interpret(await operation.request(client, params, { failWhenDisconnected: true }))
  }
}

type ForkBotSettingWrites = {
  [Method in ForkBotSettingMethod]: (
    client: RpcClient,
    params: RpcSendParams<Method>
  ) => Promise<void>
}

const writes: ForkBotSettingWrites = {
  'bots.fork.setBotAgentRules': forkSettingWrite('bots.fork.setBotAgentRules'),
  'bots.fork.setBotSkill': forkSettingWrite('bots.fork.setBotSkill'),
  'bots.fork.setBotClaudePlugin': forkSettingWrite('bots.fork.setBotClaudePlugin'),
  'bots.fork.setBotCodexPlugins': forkSettingWrite('bots.fork.setBotCodexPlugins'),
  'bots.fork.setBotMemorySharing': forkSettingWrite('bots.fork.setBotMemorySharing'),
  'bots.fork.setBotMemoryAgents': forkSettingWrite('bots.fork.setBotMemoryAgents'),
  'bots.fork.setBotProject': forkSettingWrite('bots.fork.setBotProject'),
  'bots.fork.setBotReportsTo': forkSettingWrite('bots.fork.setBotReportsTo'),
  'bots.fork.setDefaultComputer': forkSettingWrite('bots.fork.setDefaultComputer'),
  'bots.fork.setProjectBots': forkSettingWrite('bots.fork.setProjectBots'),
  'bots.fork.setProjectComputer': forkSettingWrite('bots.fork.setProjectComputer'),
  'bots.fork.setProjectInstructions': forkSettingWrite('bots.fork.setProjectInstructions'),
  'bots.fork.setProjectLeader': forkSettingWrite('bots.fork.setProjectLeader'),
  'bots.fork.setProjectMemorySharing': forkSettingWrite('bots.fork.setProjectMemorySharing'),
  'bots.fork.setProjectReportsTo': forkSettingWrite('bots.fork.setProjectReportsTo')
}

/** Sends the change and throws the host's refusal. */
export async function sendForkBotSetting<Method extends ForkBotSettingMethod>(
  client: RpcClient,
  change: ForkBotSettingChange<Method>
): Promise<void> {
  const write: ForkBotSettingWrites[Method] = writes[change.method]
  await write(client, change.params)
}
