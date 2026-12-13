import { parseBotAvatar, uploadAvatar } from '../../shared/bot-avatar'
import type { Bot } from '../../shared/bot-types'
import type { BotController } from '../bots/bot-controller'
import type { ForkStore } from '../fork-store/fork-store'

const PICTURE_KIND = 'assistant'
const PICTURE_KEY = 'default-picture'
const ORCA_MARK_AVATAR = uploadAvatar('acb9f6c7f5a03548')
export type AssistantPictureHost = {
  bots: Pick<BotController, 'list' | 'setAvatarImage' | 'generationRevision'>
  readDefaultPicture(): Promise<Uint8Array>
}

function givenTo(store: ForkStore, botId: string): boolean {
  const value = store.read(PICTURE_KIND, PICTURE_KEY)
  return typeof value === 'object' && value !== null && 'botId' in value && value.botId === botId
}

function keepsOldDefault(bot: Bot): boolean {
  // The seed was a revision-checked upload over a mascot; a manual upload has no mascot anchor.
  return (
    bot.avatar === ORCA_MARK_AVATAR &&
    bot.avatarRevision === 1 &&
    parseBotAvatar(bot.generatedOverMascot ?? null)?.kind === 'mascot'
  )
}

export async function giveAssistantDefaultPicture(
  host: AssistantPictureHost,
  store: ForkStore,
  bot: Bot
): Promise<Bot> {
  const oldDefault = keepsOldDefault(bot)
  if (!oldDefault && givenTo(store, bot.id)) {
    return bot
  }

  const revision = bot.avatarRevision ?? 0
  const untouched =
    revision === 0 &&
    !bot.avatarRevisionEpoch &&
    !bot.avatarColor &&
    !bot.avatarOutfit &&
    (bot.avatar === null || parseBotAvatar(bot.avatar)?.kind === 'mascot')
  if (!untouched && !oldDefault) {
    store.write(PICTURE_KIND, PICTURE_KEY, { botId: bot.id, givenAt: Date.now() })
    return bot
  }

  let next: Bot
  try {
    const png = await host.readDefaultPicture()
    next = await host.bots.setAvatarImage(bot.id, png, revision, bot.avatarRevisionEpoch)
  } catch (error) {
    if (error instanceof Error && error.message === 'bot_avatar_changed') {
      // Recover a home write that reached disk before the catalog save, or use the owner's newer choice.
      await host.bots.generationRevision(bot.id, revision, bot.avatarRevisionEpoch)
      return host.bots.list().find((entry) => entry.id === bot.id) ?? bot
    }
    throw error
  }
  store.write(PICTURE_KIND, PICTURE_KEY, { botId: bot.id, givenAt: Date.now() })
  return next
}
