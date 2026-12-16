import { vi } from 'vitest'
import * as ownerAuthority from '../fork-assistant/willy-owner-authority'
import * as outsideContent from '../fork-assistant/assistant-always-allow'
import { WILLY_HOME_CALLER, WILLY_YOURS_CALLER } from './fork-status-sweep.test-fixture'

export function mockSweepOwnerRequest() {
  const request = { requestId: 'fixture', current: () => true }
  const authority = vi
    .spyOn(ownerAuthority, 'willyAuthority')
    .mockImplementation((caller, method = '') =>
      caller === WILLY_YOURS_CALLER || caller === WILLY_HOME_CALLER
        ? { method, grantId: null, request }
        : undefined
    )
  const taint = vi.spyOn(outsideContent, 'assistantChatTainted').mockReturnValue(false)
  return () => {
    authority.mockRestore()
    taint.mockRestore()
  }
}
