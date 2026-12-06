import { describe, expect, it } from 'vitest'
import { createPageBarRailClaims } from './page-bar-rail-claims'

const bar = (label: string) => ({
  top: [{ id: 't0', icon: 'ChevronLeft' as const, label }],
  bottom: []
})

describe('page bar rail claims', () => {
  it('gives the column to the newest bar and back to the one under it when that one leaves', () => {
    const posted: [string, string | null][] = []
    const claims = createPageBarRailClaims((owner, claim) =>
      posted.push([owner, claim ? claim.top[0]!.label : null])
    )
    claims.claim('main', 1, bar('main'))
    claims.claim('sub', 2, bar('sub'))
    // The screen under an open sub-page updates without taking the column back.
    claims.claim('main', 1, bar('main again'))
    expect(claims.top()).toBe('sub')
    claims.release('sub')
    expect(claims.top()).toBe('main')
    claims.release('main')
    expect(posted).toEqual([
      ['main', 'main'],
      ['sub', 'sub'],
      ['main', 'main again'],
      ['main', null]
    ])
  })
})
