import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const ForkSetDefaultComputer = lazyZodSchema(() =>
  z.object({ computer: z.string().min(1).max(512) })
)
