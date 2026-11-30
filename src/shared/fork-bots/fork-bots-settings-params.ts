import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { MAX_PROJECT_BOTS } from './fork-bots-settings-types'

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
