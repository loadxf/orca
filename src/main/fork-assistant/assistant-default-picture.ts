// The assistant wears Orca's blue mark from the start. It is given once per assistant, so a picture the
// owner picks afterwards stays, and an upload the owner already gave it is never replaced.
import { isUploadAvatar } from '../../shared/bot-avatar'
import type { Bot } from '../../shared/bot-types'
import type { ForkStore } from '../fork-store/fork-store'

const PICTURE_KIND = 'assistant'
const PICTURE_KEY = 'default-picture'

export type AssistantPictureHost = {
  setAvatarImage(botId: string, png: Uint8Array): Promise<Bot>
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
  const next = isUploadAvatar(bot.avatar)
    ? bot
    : await host.setAvatarImage(bot.id, await host.readDefaultPicture())
  store.write(PICTURE_KIND, PICTURE_KEY, { botId: bot.id, givenAt: Date.now() })
  return next
}
