import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FORK_GATED_RPC_METHODS } from './fork-gated-methods'
import { applyWindowOwnerRule } from '../../main/fork-pairing/owner-rule'
import { phoneRelayOwnerRefusal } from '../../main/fork-pairing/phone-owner-gate'
import { MOBILE_BOT_RPC_METHODS } from '../../main/runtime/rpc/server/runtime-rpc-mobile-bot-methods'

const OWNER_CHAT_ACTION_METHODS = [
  'bots.fork.switchChatModel',
  'bots.fork.handoffChat',
  'bots.fork.finishChat',
  'bots.fork.unarchiveChat'
] as const

describe('FORK_GATED_RPC_METHODS owner-only chat actions', () => {
  beforeEach(() => {
    applyWindowOwnerRule((deviceId) => deviceId === 'marked-phone')
  })

  afterEach(() => {
    applyWindowOwnerRule(null)
  })

  it('refuses relaying owner-only bot chat actions for an unmarked phone while allowing a marked phone', () => {
    const mobileAllowed = new Set<string>(MOBILE_BOT_RPC_METHODS)
    for (const method of OWNER_CHAT_ACTION_METHODS) {
      expect(mobileAllowed.has(method)).toBe(true)
      expect(FORK_GATED_RPC_METHODS.has(method)).toBe(true)
      expect(phoneRelayOwnerRefusal(method, 'unmarked-phone')).toMatch(/^fork_owner_only:/)
      expect(phoneRelayOwnerRefusal(method, 'marked-phone')).toBeNull()
    }
    expect(phoneRelayOwnerRefusal('bots.list', 'unmarked-phone')).toBeNull()
  })
})
