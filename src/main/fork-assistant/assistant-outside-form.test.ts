// Plan 13: what an outside chat writes by itself is read from its reply form; a reply and a
// hand-off are kept for the owner's approval, and text outside the blocks is the summary.
import { describe, expect, it } from 'vitest'
import { readOutsideForm } from './assistant-outside-form'

describe('an outside chat’s reply form', () => {
  it('reads each block, and leaves the rest as the summary', () => {
    const form = readOutsideForm(
      [
        'Dana asks to move Friday’s review.',
        'BEGIN REPLY',
        'Friday works; 2pm?',
        'END REPLY',
        'BEGIN NOTE',
        'Dana prefers afternoons.',
        'END NOTE',
        'BEGIN TASK',
        'Confirm the review time with Dana.',
        'END TASK',
        'BEGIN HANDOFF Builder',
        'Prepare the review notes.',
        'END HANDOFF',
        'BEGIN NEED',
        'calendar',
        'END NEED'
      ].join('\n')
    )
    expect(form).toEqual({
      summary: 'Dana asks to move Friday’s review.',
      reply: 'Friday works; 2pm?',
      notes: ['Dana prefers afternoons.'],
      tasks: ['Confirm the review time with Dana.'],
      handoff: { bot: 'Builder', text: 'Prepare the review notes.' },
      need: 'calendar'
    })
  })

  it('takes nothing from a reply with no blocks', () => {
    expect(readOutsideForm('Just a summary.')).toEqual({
      summary: 'Just a summary.',
      notes: [],
      tasks: []
    })
  })

  it('requires one complete, unfenced reply block before offering a draft', () => {
    const reply = 'BEGIN REPLY\nI can review it tomorrow.\nEND REPLY'
    expect(readOutsideForm(reply.replaceAll('\n', '\r\n')).reply).toBe('I can review it tomorrow.')
    for (const text of [
      [reply, reply].join('\n'),
      'BEGIN REPLY\nAn unfinished draft',
      ['````text', '```', reply, '````'].join('\n'),
      ['BEGIN NOTE', reply, 'END NOTE'].join('\n')
    ]) {
      expect(readOutsideForm(text).reply).toBeUndefined()
    }
  })
})
