// Plan 8.1: a hierarchy that applies never has a loop, however many its old defaults made.
import { describe, expect, it } from 'vitest'
import { effectiveHierarchy, hierarchyLoop } from './fork-hierarchy'

describe('the hierarchy as it applies', () => {
  it('breaks every loop, not only the first one found', () => {
    const hierarchy = effectiveHierarchy({
      botIds: ['c', 'b1', 'b2', 'a1', 'a2'],
      leaderBotId: null,
      overrides: {},
      defaults: { c: 'a1', a1: 'a2', a2: 'a1', b1: 'b2', b2: 'b1' }
    })
    expect(hierarchyLoop(hierarchy.reportsTo)).toBeNull()
    expect(hierarchy.reportsTo).toEqual({ c: 'a1', a2: 'a1', b2: 'b1' })
  })
})
