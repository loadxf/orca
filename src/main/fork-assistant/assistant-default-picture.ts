// The assistant wears the Fuzzy Orca mascot on its own swatch. It is given once per assistant, so a picture
// picked afterwards stays; an earlier build's default (Orca's blue mark, then the FAS-03 upload) moves to it
// only while it is still exactly as that build gave it.
import {
  mascotAvatar,
  parseBotAvatar,
  uploadAvatar,
  WILLY_DEFAULT_AVATAR_VERSION
} from '../../shared/bot-avatar'
import type { Bot } from '../../shared/bot-types'
import type { BotController } from '../bots/bot-controller'
import type { ForkStore } from '../fork-store/fork-store'

const PICTURE_KIND = 'assistant'
const PICTURE_KEY = 'default-picture'
export const ASSISTANT_DEFAULT_AVATAR = mascotAvatar('F16')
const ORCA_MARK_AVATAR = uploadAvatar('acb9f6c7f5a03548')
const FAS03_AVATAR = uploadAvatar(WILLY_DEFAULT_AVATAR_VERSION)

export type AssistantPictureHost = {
  bots: Pick<BotController, 'update' | 'list' | 'generationRevision'>
}

function receipt(store: ForkStore, botId: string): { botId: unknown; avatar?: unknown } | null {
  const value = store.read(PICTURE_KIND, PICTURE_KEY)
  return typeof value === 'object' && value !== null && 'botId' in value && value.botId === botId
    ? value
    : null
}

// Names F16, so an earlier build's receipt (no avatar) still lets its default move once, and this one never again.
function settle(store: ForkStore, botId: string): void {
  store.write(PICTURE_KIND, PICTURE_KEY, {
    botId,
    avatar: ASSISTANT_DEFAULT_AVATAR,
    givenAt: Date.now()
  })
}

/** No picture, color or outfit was ever chosen for it. */
function untouched(bot: Bot): boolean {
  return (
    (bot.avatarRevision ?? 0) === 0 &&
    !bot.avatarRevisionEpoch &&
    !bot.avatarColor &&
    !bot.avatarOutfit &&
    (bot.avatar === null || parseBotAvatar(bot.avatar)?.kind === 'mascot')
  )
}

/** An earlier default as it was given: any later picture, color or outfit choice raises the revision. */
function earlierDefault(bot: Bot): boolean {
  if (bot.avatarColor || bot.avatarOutfit || bot.avatarRevisionEpoch) {
    return false
  }
  const revision = bot.avatarRevision ?? 0
  const anchor = parseBotAvatar(bot.generatedOverMascot ?? null)?.kind
  // The mark was a revision-checked upload over a mascot; a manual upload has no mascot anchor.
  const mark = bot.avatar === ORCA_MARK_AVATAR && revision === 1 && anchor === 'mascot'
  // FAS-03 was a revision-checked upload over a fresh assistant's mascot (revision 1, anchored) or over
  // the mark (revision 2, which left no anchor); an owner's FAS-03 upload matches neither.
  const fas03 =
    bot.avatar === FAS03_AVATAR &&
    ((revision === 1 && anchor === 'mascot') ||
      (revision === 2 && bot.generatedOverMascot === undefined))
  return mark || fas03
}

export async function giveAssistantDefaultPicture(
  host: AssistantPictureHost,
  store: ForkStore,
  bot: Bot
): Promise<Bot> {
  const given = receipt(store, bot.id)
  if (given?.avatar === ASSISTANT_DEFAULT_AVATAR) {
    return bot
  }
  const earlier = earlierDefault(bot)
  if (!earlier && (given || !untouched(bot))) {
    settle(store, bot.id)
    return bot
  }
  let wrote = false
  // Decided in the bots' queue against the picture saved there, so a choice that landed meanwhile wins.
  const next = await host.bots.update(
    bot.id,
    (current) => {
      if (
        current.avatar !== bot.avatar ||
        (current.avatarRevision ?? 0) !== (bot.avatarRevision ?? 0) ||
        current.avatarRevisionEpoch !== bot.avatarRevisionEpoch
      ) {
        return null
      }
      wrote = true
      return { avatar: ASSISTANT_DEFAULT_AVATAR, avatarColor: null }
    },
    { automatic: true }
  )
  if (wrote) {
    settle(store, bot.id)
    return next
  }
  // A home write that landed before its profile save is saved now; an owner's newer choice stays.
  await host.bots.generationRevision(bot.id, bot.avatarRevision ?? 0, bot.avatarRevisionEpoch)
  const recovered = host.bots.list().find((entry) => entry.id === bot.id) ?? next
  if (!earlierDefault(recovered)) {
    settle(store, bot.id)
  }
  return recovered
}
