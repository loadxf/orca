// Plan 13: a stage-2 change from anything but the owner's own turns always asks, even under
// "always allow"; one from the owner's turns is done at once when "always allow" covers it.
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import type * as ForkStoreModule from '../fork-store/fork-store'
import { writeAlwaysAllow } from './assistant-always-allow'
import { waitingAsks } from './assistant-ask-store'
import { proposeReviewChanges, readTarget } from './assistant-review-changes'
import type { ReviewRun } from './assistant-review-excerpts'

let store = ForkStore.inMemory()
vi.mock('../fork-store/fork-store', async (load) => ({
  ...(await load<typeof ForkStoreModule>()),
  getActiveForkStore: () => store
}))
const ran: string[] = []
vi.mock('./assistant-owner-call', () => ({
  ownerCall: () => async (method: string) => {
    ran.push(method)
    return { ok: true }
  }
}))
vi.mock('./assistant-ask-announce', () => ({ runtimeAskAnnouncer: () => () => {} }))

async function propose(sort: ReviewRun['sort']) {
  const folder = await mkdtemp(join(tmpdir(), 'bots-'))
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the change reads bots.list only.
  const runtime = { bots: { list: () => [{ id: 'builder', name: 'Builder', folder }] } } as never
  const run: ReviewRun = { key: sort, sort, lines: [], ownerWords: [], until: {} }
  await proposeReviewChanges(
    run,
    [{ bot: 'Builder', target: 'skill:tests', text: 'Run tests first.' }],
    {
      runtime,
      draft: async () => 'BEGIN FILE\n# Tests\nRun them first.\nEND FILE'
    }
  )
}

describe('the review’s second stage', () => {
  it('reads soul and skill targets only', () => {
    expect(readTarget('soul')).toEqual({ kind: 'soul' })
    expect(readTarget('skill:tests')).toEqual({ kind: 'skill', name: 'tests' })
    expect(readTarget('memory')).toBeNull()
  })

  it('asks for a change drawn from other bots, even under always allow; does one of the owner’s at once', async () => {
    store = ForkStore.inMemory()
    writeAlwaysAllow({ 'change-bot': { on: true, only: [] } }, store)
    await propose('bots')
    expect(waitingAsks(store).map((ask) => ask.method)).toEqual(['bots.fork.proposeSkill'])
    expect(ran).toEqual([])
    await propose('yours')
    expect(ran).toEqual(['bots.fork.proposeSkill'])
  })
})
