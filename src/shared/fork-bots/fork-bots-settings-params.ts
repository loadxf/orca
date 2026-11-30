import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import {
  MAX_BOT_AGENT_RULES_LENGTH,
  MAX_PROJECT_BOTS,
  MAX_PROJECT_INSTRUCTIONS_LENGTH
} from './fork-bots-settings-types'

export const ForkSetDefaultComputer = lazyZodSchema(() =>
  z.object({ computer: z.string().min(1).max(512) })
)

const ProjectId = lazyZodSchema(() => z.string().min(1).max(512))

export const ForkSetProjectComputer = lazyZodSchema(() =>
  z.object({ projectId: ProjectId, computer: z.string().min(1).max(512).nullable() })
)

export const ForkSetProjectBots = lazyZodSchema(() =>
  z.object({
    projectId: ProjectId,
    // Checked against the limit in the host, so an over-full list gets the limit's own error.
    botIds: z.array(z.string().min(1).max(256)).max(MAX_PROJECT_BOTS * 2)
  })
)

export const ForkSetProjectInstructions = lazyZodSchema(() =>
  z.object({
    projectId: ProjectId,
    // The host checks the limit itself, so an over-long text gets the limit's own error.
    text: z.string().max(MAX_PROJECT_INSTRUCTIONS_LENGTH * 2)
  })
)

export const ForkSetBotProject = lazyZodSchema(() =>
  z.object({ botId: z.string().min(1).max(256), projectId: ProjectId, assigned: z.boolean() })
)

const botId = () => z.string().min(1).max(256)

export const ForkSetProjectLeader = lazyZodSchema(() =>
  z.object({ projectId: ProjectId, botId: botId().nullable() })
)

export const ForkSetProjectReportsTo = lazyZodSchema(() =>
  z.object({
    projectId: ProjectId,
    botId: botId(),
    reportsTo: z.union([z.literal('default'), z.literal('none'), z.object({ botId: botId() })])
  })
)

export const ForkSetBotReportsTo = lazyZodSchema(() =>
  z.object({ botId: botId(), reportsTo: botId().nullable() })
)

export const ForkSetBotSkill = lazyZodSchema(() =>
  z.object({
    botId: botId(),
    repoId: z.string().min(1).max(512),
    skill: z.string().min(1).max(512),
    on: z.boolean()
  })
)

export const ForkSetBotClaudePlugin = lazyZodSchema(() =>
  // `on` null follows the account-wide choice again.
  z.object({ botId: botId(), plugin: z.string().min(1).max(512), on: z.boolean().nullable() })
)

export const ForkSetBotCodexPlugins = lazyZodSchema(() =>
  z.object({ botId: botId(), on: z.boolean() })
)

export const ForkSetBotMemorySharing = lazyZodSchema(() =>
  z.object({
    botId: botId(),
    mode: z.enum(['all', 'chosen', 'project', 'none']),
    bots: z.array(botId()).max(500),
    projects: z.array(z.string().min(1).max(512)).max(500)
  })
)

export const ForkSetBotMemoryAgents = lazyZodSchema(() =>
  z.object({ botId: botId(), on: z.boolean() })
)

export const ForkSetProjectMemorySharing = lazyZodSchema(() =>
  z.object({ projectId: ProjectId, on: z.boolean() })
)

export const ForkReadBotMemory = lazyZodSchema(() => z.object({ botId: botId() }))

export const ForkSetBotAgentRules = lazyZodSchema(() =>
  // The host checks the limit itself, so an over-long text gets the limit's own error.
  z.object({ botId: botId(), text: z.string().max(MAX_BOT_AGENT_RULES_LENGTH * 2) })
)
