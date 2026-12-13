import { describe, expect, it } from 'vitest'
import { reviewAvatar } from './bot-share-review-avatar'

describe('reviewAvatar', () => {
  it("shows an older host's retired shared mascot as its stand-in, in the shared color", () => {
    const review = {
      avatarDataUrl: null,
      bot: { name: 'Scout', avatar: { mascot: 'A1', color: '#f4c4cf', outfit: 'tie' } }
    }
    expect(reviewAvatar(review)).toEqual({ kind: 'mascot', id: 'F14', color: '#f4c4cf' })
  })
})
