// The browser automation dispatcher calls as the window, so it must serve page automation and nothing else.
import { describe, expect, it } from 'vitest'
import { BROWSER_CLIENT_AUTOMATION_METHODS } from '../../../../shared/browser/client-hosting/browser-client-automation-protocol'
import { LazyRpcMethodLoader } from '../../../runtime/rpc/lazy-rpc-method-group'
import { browserClientAutomationLazyGroups } from './browser-client-automation-dispatch-groups'

describe('the browser automation dispatcher’s methods', () => {
  it('loads every automation command and no other', async () => {
    const loader = new LazyRpcMethodLoader([], browserClientAutomationLazyGroups())
    for (const outside of [
      'bots.fork.setAssistantAlwaysAllow',
      'browser.screencast',
      'status.get'
    ]) {
      expect(loader.ensureMethodLoaded(outside)).toBeNull()
    }
    await loader.ensureMethodLoaded('browser.click')
    expect([...loader.registry.keys()].sort()).toEqual(
      [...BROWSER_CLIENT_AUTOMATION_METHODS].sort()
    )
  })
})
