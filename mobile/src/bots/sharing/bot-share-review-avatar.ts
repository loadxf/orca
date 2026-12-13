// The picture a shared bot's review shows, as the new bot will look when it keeps the shared picture.
import { botMascotIdFrom } from '../../../../src/shared/bot-avatar'
import type { MobileBotAvatarSource } from '../host-bot-row-facts'
import type { PhoneShareReview } from './bot-share-receive-operations'

/** The picture the review shows: the shared image, else its mascot in its shared look, else its first letter. */
export function reviewAvatar(review: {
  avatarDataUrl: PhoneShareReview['avatarDataUrl']
  bot: Pick<PhoneShareReview['bot'], 'name' | 'avatar'>
}): MobileBotAvatarSource {
  const shared = review.bot.avatar
  // An older host's review names a retired mascot; show the creature it maps to.
  const mascot = shared?.mascot ? botMascotIdFrom(shared.mascot) : null
  return review.avatarDataUrl
    ? { kind: 'image', uri: review.avatarDataUrl }
    : mascot
      ? { kind: 'mascot', id: mascot, ...(shared?.color ? { color: shared.color } : {}) }
      : { kind: 'text', text: review.bot.name.slice(0, 1).toUpperCase() }
}
