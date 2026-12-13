// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useNewBotPicture } from './use-new-bot-picture'

describe('a new bot from a shared mascot', () => {
  it("is made on the sharer's tile color, a retired mascot as its stand-in", () => {
    const { result } = renderHook(() =>
      useNewBotPicture({ colors: true }, 'H1', undefined, { color: '#f4c4cf' })
    )
    expect(result.current).toMatchObject({ avatar: 'mascot:F06', avatarColor: '#f4c4cf' })
  })
})

describe('unsaved-picture tracking', () => {
  it('marks any picture change dirty, until reset, so leaving confirms the discard', () => {
    const { result } = renderHook(() => useNewBotPicture({ colors: true }))
    expect(result.current.dirty).toBe(false)
    act(() => result.current.onUpload('cGln', -1))
    expect(result.current.dirty).toBe(true)
    act(() => result.current.reset())
    expect(result.current.dirty).toBe(false)
    act(() => result.current.onColorChange?.('#f4c4cf'))
    expect(result.current.dirty).toBe(true)
    act(() => result.current.reset())
    act(() => result.current.descriptionDraft.onChange('a fox in a scarf'))
    expect(result.current.dirty).toBe(true)
  })
})
