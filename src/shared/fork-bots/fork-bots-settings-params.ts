import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const ForkSetDefaultComputer = lazyZodSchema(() =>
  z.object({ computer: z.string().min(1).max(512) })
)

const ProjectId = lazyZodSchema(() => z.string().min(1).max(512))

export const ForkSetProjectComputer = lazyZodSchema(() =>
  z.object({ projectId: ProjectId, computer: z.string().min(1).max(512).nullable() })
)
