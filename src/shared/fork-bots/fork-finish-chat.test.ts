import { describe, expect, it } from 'vitest'
import {
  FINISH_COMPLETE_SENTINEL,
  finishReviewReplyOf,
  parseFinishReviewReply,
  type FinishReviewTurnEnd
} from './fork-chat-actions'

describe('parseFinishReviewReply', () => {
  it('treats ALL_COMPLETE as complete', () => {
    expect(parseFinishReviewReply(FINISH_COMPLETE_SENTINEL)).toEqual({ outcome: 'complete' })
    expect(parseFinishReviewReply(`\`${FINISH_COMPLETE_SENTINEL}\``)).toEqual({
      outcome: 'complete'
    })
  })

  it('extracts Still Open bullet items without losing wording', () => {
    expect(
      parseFinishReviewReply(
        'Still Open\n- Update mobile theme test\n• Confirm archive toast\n3) Verify bundle'
      )
    ).toEqual({
      outcome: 'still-open',
      items: ['Update mobile theme test', 'Confirm archive toast', 'Verify bundle']
    })
  })

  it('treats Still Open followed by None as complete', () => {
    expect(parseFinishReviewReply('Still Open\n- None')).toEqual({ outcome: 'complete' })
  })
})

describe('finishReviewReplyOf', () => {
  it('passes only the review turn’s own clean answer, so nothing else can archive a chat', () => {
    expect(
      finishReviewReplyOf({
        outcome: 'success',
        message: ` ${FINISH_COMPLETE_SENTINEL}
`
      })
    ).toBe(FINISH_COMPLETE_SENTINEL)
    const unanswered: FinishReviewTurnEnd[] = [
      'timed_out',
      { unavailable: 'shared' },
      { outcome: 'cancellation', message: FINISH_COMPLETE_SENTINEL },
      { outcome: 'superseded', message: FINISH_COMPLETE_SENTINEL },
      { outcome: 'failure', message: FINISH_COMPLETE_SENTINEL },
      { outcome: 'success', message: '  ' }
    ]
    for (const ended of unanswered) {
      expect(() => finishReviewReplyOf(ended)).toThrow(/^finish_/)
    }
  })
})
