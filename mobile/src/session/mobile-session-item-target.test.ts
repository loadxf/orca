import { expect, it } from 'vitest'
import {
  isMobileSessionBotPanelTarget,
  mobileSessionBotItemsTarget,
  parseMobileSessionBotItemsTarget
} from './mobile-session-item-target'

it("carries a Needs me item to its bot's Items, and the long-press Items with none", () => {
  const item = mobileSessionBotItemsTarget('item-7f3a')
  expect(parseMobileSessionBotItemsTarget(item)).toEqual({ item: 'item-7f3a' })
  expect(isMobileSessionBotPanelTarget(item)).toBe(true)
  expect(parseMobileSessionBotItemsTarget(mobileSessionBotItemsTarget())).toEqual({ item: null })
  expect(parseMobileSessionBotItemsTarget(JSON.stringify({ botSettings: true }))).toBeNull()
  expect(parseMobileSessionBotItemsTarget('{"botPanel":"items","item":""}')).toBeNull()
})
