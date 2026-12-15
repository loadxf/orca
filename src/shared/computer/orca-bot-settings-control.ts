import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const OrcaBotSettingsControl = lazyZodSchema(() =>
  z.strictObject({
    action: z.enum(['open', 'pause', 'resume']),
    botId: z.uuid(),
    version: z.number().int().nonnegative()
  })
)

export type OrcaBotSettingsControl = z.output<typeof OrcaBotSettingsControl>

export type OrcaBotSettingsSelection = {
  requestId: string
  botId: string
  actor: { id: string; name: string }
}

export type OrcaBotSettingsSelectionReply = {
  requestId: string
  selectedBotId: string | null
}

export type OrcaBotSettingsSelectionBridge = {
  onSelectBotSettingsForAgent?: (
    callback: (request: OrcaBotSettingsSelection) => void
  ) => () => void
  replySelectBotSettingsForAgent?: (result: OrcaBotSettingsSelectionReply) => void
}

export type OrcaBotSettingsState = {
  id: string
  name: string
  paused: boolean
  version: number
}

export const ORCA_BOT_SETTINGS_SELECT = 'ui:selectBotSettingsForAgent'
export const ORCA_BOT_SETTINGS_SELECTED = 'ui:selectBotSettingsForAgentReply'
