// Plan 5.6: undo puts back only what its line changed, and never deletes a file the line didn't make.
import { describe, expect, it } from 'vitest'
import { textHash, undoneText } from './assistant-activity'

describe('undoing a line of the activity list', () => {
  it('removes only the lines it appended, even after the file changed', () => {
    const undo = { path: 'MEMORY.md', previous: '- a\n', added: '- b\n' }
    expect(undoneText(undo, '- a\n- b\n- c\n')).toEqual({ text: '- a\n- c\n' })
    expect(undoneText(undo, '- a\n- c\n')).toHaveProperty('refused')
    expect(undoneText({ ...undo, previous: null }, '- b\n')).toEqual({ text: null })
    expect(undoneText({ ...undo, previous: null }, '- b\n- c\n')).toEqual({ text: '- c\n' })
  })

  it('puts a whole-file change back only while the file is as the line left it', () => {
    const undo = { path: 'SOUL.md', previous: null, afterHash: textHash('new\n') }
    expect(undoneText(undo, 'new\n')).toEqual({ text: null })
    expect(undoneText(undo, 'new\nedited\n')).toHaveProperty('refused')
    expect(undoneText({ path: 'SOUL.md', previous: null }, 'new\n')).toHaveProperty('refused')
  })
})
