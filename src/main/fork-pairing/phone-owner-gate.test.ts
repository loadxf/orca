// Decision 40 for phones: only a phone marked as yours turns plugins on, and only it may have an
// owner-only command relayed to a server, which cannot judge the phone itself.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyWindowOwnerRule } from './owner-rule'
import { assertPhoneIsOwner, phoneRelayOwnerRefusal } from './phone-owner-gate'

const marked = new Set<string>()

beforeEach(() => {
  marked.clear()
  marked.add('marked-phone')
  applyWindowOwnerRule((deviceId) => marked.has(deviceId))
})

afterEach(() => applyWindowOwnerRule(null))

const phone = (deviceId: string, delegated = false) => ({
  caller: { kind: 'paired-device' as const, deviceId },
  callerScope: { kind: 'mobile' as const, delegated }
})

describe('assertPhoneIsOwner', () => {
  it('lets only a marked phone of its own through', () => {
    expect(() => assertPhoneIsOwner(phone('marked-phone'), 'plugins.setEnabled')).not.toThrow()
    expect(() => assertPhoneIsOwner(phone('other-phone'), 'plugins.setEnabled')).toThrow(
      /^fork_owner_only:/
    )
    // A phone a paired computer registered never counts, even under a marked id.
    expect(() => assertPhoneIsOwner(phone('marked-phone', true), 'plugins.setEnabled')).toThrow(
      /^fork_owner_only:/
    )
  })

  it('leaves the window, the CLI and paired computers to their own checks', () => {
    expect(() => assertPhoneIsOwner({ caller: { kind: 'desktop' } }, 'x')).not.toThrow()
    expect(() => assertPhoneIsOwner({ caller: { kind: 'local-cli' } }, 'x')).not.toThrow()
    expect(() =>
      assertPhoneIsOwner(
        {
          caller: { kind: 'paired-device', deviceId: 'computer' },
          callerScope: { kind: 'runtime-paired', grants: [] }
        },
        'x'
      )
    ).not.toThrow()
  })
})

describe('phoneRelayOwnerRefusal', () => {
  it('refuses relaying an owner-only command for an unmarked phone', () => {
    expect(phoneRelayOwnerRefusal('bots.fork.setBotAgentRules', 'other-phone')).toMatch(
      /^fork_owner_only:/
    )
    expect(phoneRelayOwnerRefusal('bots.memory.edit', 'other-phone')).toMatch(/^fork_owner_only:/)
    expect(phoneRelayOwnerRefusal('bots.fork.setBotAgentRules', 'marked-phone')).toBeNull()
  })

  it("refuses relaying the owner's items, read or answered, for an unmarked phone", () => {
    expect(phoneRelayOwnerRefusal('bots.items.owner.list', 'other-phone')).toMatch(
      /^fork_owner_only:/
    )
    expect(phoneRelayOwnerRefusal('bots.items.owner.comment', 'other-phone')).toMatch(
      /^fork_owner_only:/
    )
    expect(phoneRelayOwnerRefusal('bots.items.owner.list', 'marked-phone')).toBeNull()
  })

  it('relays every other command as before', () => {
    expect(phoneRelayOwnerRefusal('bots.list', 'other-phone')).toBeNull()
  })
})
