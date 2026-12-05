// The assistant wears Orca's blue mark. It is given once per assistant, also to one made before this
// build (the owner asked for that), so a picture picked afterwards stays. An upload the owner already
// gave it is never replaced, and the write is tied to the picture it read, so one landing meanwhile wins.
import { isUploadAvatar } from '../../shared/bot-avatar'
import type { Bot } from '../../shared/bot-types'
import type { ForkStore } from '../fork-store/fork-store'

const PICTURE_KIND = 'assistant'
const PICTURE_KEY = 'default-picture'

export type AssistantPictureHost = {
  /** Refused with `bot_avatar_changed` once another picture write has landed since that revision. */
  setAvatarImage(
    botId: string,
    png: Uint8Array,
    expectedAvatarRevision: number,
    expectedAvatarEpoch: string | undefined
  ): Promise<Bot>
  /** Orca's blue mark, as the square PNG an uploaded picture must be. */
  readDefaultPicture(): Promise<Uint8Array>
}

function givenTo(store: ForkStore, botId: string): boolean {
  const value = store.read(PICTURE_KIND, PICTURE_KEY)
  return typeof value === 'object' && value !== null && 'botId' in value && value.botId === botId
}

/** The assistant with its default picture; unchanged when it was given before or the owner uploaded one. */
export async function giveAssistantDefaultPicture(
  host: AssistantPictureHost,
  store: ForkStore,
  bot: Bot
): Promise<Bot> {
  if (givenTo(store, bot.id)) {
    return bot
  }
  const next = isUploadAvatar(bot.avatar) ? bot : await writeDefaultPicture(host, bot)
  store.write(PICTURE_KIND, PICTURE_KEY, { botId: bot.id, givenAt: Date.now() })
  return next
}

async function writeDefaultPicture(host: AssistantPictureHost, bot: Bot): Promise<Bot> {
  const png = await host.readDefaultPicture()
  try {
    // With the revision, the write also keeps the mascot it replaces, so the owner can go back to it.
    return await host.setAvatarImage(bot.id, png, bot.avatarRevision ?? 0, bot.avatarRevisionEpoch)
  } catch (error) {
    if (error instanceof Error && error.message === 'bot_avatar_changed') {
      return bot
    }
    throw error
  }
}
