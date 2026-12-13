// What a mascot wore, from before the outfits were retired: still read and kept with the bot, never drawn.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** A stored outfit: any well-formed id, kept as it was saved so a load and save never loses it. */
export const BotStoredOutfitSchema = lazyZodSchema(() => z.string().regex(/^[a-z0-9-]{1,40}$/))
