// Plan 13: a review draft Orca cannot read changes nothing; a line for MEMORY.md or USER.md that the
// owner's own words don't cover goes to notes; other sorts never write memory.
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyReviewDraft, coveredByOwner, readReviewDraft } from './assistant-review'
import type { ReviewRun } from './assistant-review-excerpts'

const run = (sort: ReviewRun['sort']): ReviewRun => ({
  key: sort,
  sort,
  lines: [],
  ownerWords: ['I always want meeting summaries before nine in the morning.'],
  until: {}
})

const DRAFT = [
  'BEGIN MEMORY',
  '- Wants meeting summaries before nine in the morning',
  '- Owner secretly dislikes Builder',
  'END MEMORY',
  'BEGIN BOT Builder',
  'Its tests fail on Windows paths.',
  'END BOT'
].join('\n')

const read = (path: string) => readFile(path, 'utf8').catch(() => '')

describe('the review’s first stage', () => {
  it('reads nothing from a reply with no form', () => {
    expect(readReviewDraft('Here is my review in prose.')).toBeNull()
  })

  it('writes only covered lines to MEMORY.md, the rest to notes', async () => {
    const home = await mkdtemp(join(tmpdir(), 'review-'))
    const draft = readReviewDraft(DRAFT)!
    await applyReviewDraft(home, run('yours'), draft)
    const memory = await read(join(home, 'MEMORY.md'))
    expect(memory).toContain('meeting summaries before nine')
    expect(memory).not.toContain('dislikes Builder')
    expect(await read(join(home, 'memory', 'notes', 'review.md'))).toContain('dislikes Builder')
    expect(coveredByOwner('Owner secretly dislikes Builder', run('yours').ownerWords)).toBe(false)
  })

  it('adds a line only once when a chat is reviewed again', async () => {
    const home = await mkdtemp(join(tmpdir(), 'review-'))
    const draft = readReviewDraft(DRAFT)!
    await applyReviewDraft(home, run('yours'), draft)
    const memory = await read(join(home, 'MEMORY.md'))
    const notes = await read(join(home, 'memory', 'notes', 'review.md'))
    await applyReviewDraft(home, run('yours'), draft)
    expect(await read(join(home, 'MEMORY.md'))).toBe(memory)
    expect(await read(join(home, 'memory', 'notes', 'review.md'))).toBe(notes)
  })

  it('never writes memory from other bots’ or strangers’ turns', async () => {
    const home = await mkdtemp(join(tmpdir(), 'review-'))
    await applyReviewDraft(home, run('outside'), readReviewDraft(DRAFT)!)
    expect(await read(join(home, 'MEMORY.md'))).toBe('')
    expect(await read(join(home, 'memory', 'notes', 'review.md'))).toContain(
      'summaries before nine'
    )
  })
})

describe('findings per bot (A44)', () => {
  it('go to that bot’s file; a closed bot’s run writes only about it, apart from the others', async () => {
    const home = await mkdtemp(join(tmpdir(), 'review-'))
    const draft = readReviewDraft(
      'BEGIN BOT Builder\nWorks well with short tasks.\nEND BOT\nBEGIN BOT Secret\nForgets deadlines.\nEND BOT'
    )!
    await applyReviewDraft(home, run('bots'), draft)
    expect(await read(join(home, 'memory', 'bots', 'builder.md'))).toContain('short tasks')
    const closed = { ...run('closed'), key: 'closed:s', closedBotName: 'Secret' }
    await applyReviewDraft(home, closed, draft)
    expect(await read(join(home, 'memory', 'bots', 'closed', 'secret.md'))).toContain(
      'Forgets deadlines'
    )
    expect(await read(join(home, 'memory', 'bots', 'closed', 'builder.md'))).toBe('')
    const fresh = await mkdtemp(join(tmpdir(), 'review-'))
    await applyReviewDraft(fresh, closed, readReviewDraft(DRAFT)!)
    expect(await read(join(fresh, 'memory', 'notes', 'review.md'))).toBe('')
  })
})
