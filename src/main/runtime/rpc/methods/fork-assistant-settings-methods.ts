// The assistant's own settings over the runtime, for the owner's phone: the window's IPC handlers'
// reads and writes (assistant-ask-handlers.ts), on the same service code. Each call is refused before
// routing unless the person made it (assistant-own-settings-gate.ts); the handlers check again.
import type {
  AlwaysAllowSettings,
  AssistantLimits,
  ProviderCheck
} from '../../../../shared/fork-assistant/assistant-asks'
import type { BotAgent } from '../../../../shared/bot-types'
import {
  AssistantSetAlwaysAllow,
  AssistantSetFollowUps,
  AssistantSetLimits,
  AssistantSetRoutines,
  AssistantSetToolFreeAgent
} from '../../../../shared/fork-assistant/assistant-settings-params'
import { assertAssistantOwnSettingsCaller } from '../../../fork-assistant/assistant-own-settings-gate'
import { readAlwaysAllow, writeAlwaysAllow } from '../../../fork-assistant/assistant-always-allow'
import { readAssistantLimits, writeAssistantLimits } from '../../../fork-assistant/assistant-limits'
import {
  readRoutines,
  writeRoutines,
  type RoutineSettings
} from '../../../fork-assistant/assistant-routines'
import {
  readToolFreeAgent,
  writeToolFreeAgent
} from '../../../fork-assistant/assistant-tool-free-agent'
import { followUpsOn, setFollowUps } from '../../../fork-assistant/assistant-follow-ups'
import {
  checkAssistantProvider,
  lastProviderCheck
} from '../../../fork-assistant/assistant-provider-check'
import { reviewNow } from '../../../fork-assistant/assistant-review'
import { assistantBotId } from '../../../fork-assistant/assistant-mark'
import { defineMethod, type RpcContext } from '../core'

export type AssistantOwnSettings = {
  assistantBotId: string | null
  alwaysAllow: AlwaysAllowSettings
  toolFreeAgent: BotAgent | null
  limits: AssistantLimits
  routines: RoutineSettings
  followUps: boolean
  providerCheck: ProviderCheck | null
}

function readOwnSettings(): AssistantOwnSettings {
  return {
    assistantBotId: assistantBotId(),
    alwaysAllow: readAlwaysAllow(),
    toolFreeAgent: readToolFreeAgent(),
    limits: readAssistantLimits(),
    routines: readRoutines(),
    followUps: followUpsOn(),
    providerCheck: lastProviderCheck()
  }
}

/** Every write answers with the settings as kept, so the phone shows what the host stored. */
function written(name: string, context: RpcContext, write: () => void): AssistantOwnSettings {
  assertAssistantOwnSettingsCaller(name, context)
  write()
  return readOwnSettings()
}

export const FORK_ASSISTANT_SETTINGS_METHODS = [
  defineMethod({
    name: 'bots.fork.assistantSettings',
    permission: 'workspace',
    params: null,
    handler: (_params, context): AssistantOwnSettings => {
      assertAssistantOwnSettingsCaller('bots.fork.assistantSettings', context)
      return readOwnSettings()
    }
  }),
  defineMethod({
    name: 'bots.fork.setAssistantAlwaysAllow',
    permission: 'settings-write',
    params: AssistantSetAlwaysAllow,
    handler: (params, context) =>
      written('bots.fork.setAssistantAlwaysAllow', context, () => {
        const saved = readAlwaysAllow()
        const only = params.only ?? saved[params.kind]?.only ?? []
        writeAlwaysAllow({ ...saved, [params.kind]: { on: params.on, only } })
      })
  }),
  defineMethod({
    name: 'bots.fork.setAssistantToolFreeAgent',
    permission: 'settings-write',
    params: AssistantSetToolFreeAgent,
    handler: (params, context) =>
      written('bots.fork.setAssistantToolFreeAgent', context, () =>
        writeToolFreeAgent(params.agent)
      )
  }),
  defineMethod({
    name: 'bots.fork.setAssistantLimits',
    permission: 'settings-write',
    params: AssistantSetLimits,
    handler: (params, context) =>
      written('bots.fork.setAssistantLimits', context, () => writeAssistantLimits(params.limits))
  }),
  defineMethod({
    name: 'bots.fork.setAssistantRoutines',
    permission: 'settings-write',
    params: AssistantSetRoutines,
    handler: (params, context) =>
      written('bots.fork.setAssistantRoutines', context, () => writeRoutines(params.routines))
  }),
  defineMethod({
    name: 'bots.fork.setAssistantFollowUps',
    permission: 'settings-write',
    params: AssistantSetFollowUps,
    handler: async (params, context): Promise<AssistantOwnSettings> => {
      assertAssistantOwnSettingsCaller('bots.fork.setAssistantFollowUps', context)
      await setFollowUps(context.runtime, params.on)
      return readOwnSettings()
    }
  }),
  defineMethod({
    // Two short chats on its provider, so it answers once they end (up to a few minutes).
    name: 'bots.fork.checkAssistantProvider',
    permission: 'settings-write',
    params: null,
    handler: async (_params, context): Promise<ProviderCheck> => {
      assertAssistantOwnSettingsCaller('bots.fork.checkAssistantProvider', context)
      return checkAssistantProvider(context.runtime)
    }
  }),
  defineMethod({
    name: 'bots.fork.reviewAssistantChatsNow',
    permission: 'settings-write',
    params: null,
    handler: async (_params, context): Promise<{ lines: string[] }> => {
      assertAssistantOwnSettingsCaller('bots.fork.reviewAssistantChatsNow', context)
      return { lines: await reviewNow(context.runtime) }
    }
  })
]
