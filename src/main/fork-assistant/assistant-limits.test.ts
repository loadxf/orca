// Plan 13: a daily limit stops the runs it covers; quiet hours hold unprompted messages.
import { describe, expect, it } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import {
  inQuietHours,
  readAssistantLimits,
  takeMessage,
  takeRun,
  writeAssistantLimits
} from './assistant-limits'

const at = (hour: number) => new Date(2026, 11, 2, hour, 30)

describe('the assistant’s limits', () => {
  it('stop runs of a kind once today’s are used, and start again the next day', () => {
    const store = ForkStore.inMemory()
    writeAssistantLimits({ ...readAssistantLimits(store), reviewRunsPerDay: 2 }, store)
    expect(takeRun('review', store, at(9))).toBe(true)
    expect(takeRun('review', store, at(10))).toBe(true)
    expect(takeRun('review', store, at(11))).toBe(false)
    expect(takeRun('routine', store, at(11))).toBe(true)
    expect(takeRun('review', store, new Date(2026, 11, 3, 9))).toBe(true)
  })

  it('hold messages in quiet hours, across midnight, and when set to stay quiet', () => {
    const store = ForkStore.inMemory()
    const limits = readAssistantLimits(store)
    expect(inQuietHours(limits, at(23))).toBe(true)
    expect(inQuietHours(limits, at(3))).toBe(true)
    expect(takeMessage(store, at(12))).toBe(true)
    expect(takeMessage(store, at(23))).toBe(false)
    writeAssistantLimits({ ...limits, level: 'off' }, store)
    expect(takeMessage(store, at(12))).toBe(false)
  })
})
