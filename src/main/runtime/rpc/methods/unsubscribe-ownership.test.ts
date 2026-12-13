import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RuntimeSubscriptionRegistry } from '../../client/runtime-subscription-registry'
import { setRuntimeBrowserCommandsFactory } from '../../browser/installation/runtime-browser-commands-factory'
import { RpcDispatcher } from '../dispatcher'
import { NOTIFICATION_METHODS } from './notifications/notifications'
import { ACCOUNT_METHODS } from './accounts/accounts'
import { BROWSER_SCREENCAST_METHODS } from './browser/browser-screencast'
import { FILE_METHODS } from './files/files'
import { ORCA_ACCOUNT_METHODS } from './orca-account'
import { CLIENT_EVENT_METHODS } from './client-events/client-events'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { OWNER_RPC_CALLER_SCOPE } from '../callers/rpc-caller-scope'
import { DESKTOP_RPC_CALLER } from '../callers/rpc-caller-identity'

function createRuntimeWithRegistry(registry: RuntimeSubscriptionRegistry): OrcaRuntimeService {
  const surface: Pick<
    OrcaRuntimeService,
    | 'getRuntimeId'
    | 'registerSubscriptionCleanup'
    | 'registerOwnedSubscriptionCleanup'
    | 'cleanupSubscription'
    | 'cleanupSubscriptionAndWait'
    | 'cleanupSubscriptionsByPrefix'
    | 'cleanupSubscriptionsForConnection'
    | 'cleanupSubscriptionIfOwnedByConnection'
    | 'cleanupSubscriptionAndWaitIfOwnedByConnection'
    | 'getSubscriptionRegistrationVersion'
    | 'releaseSubscriptionByRequest'
  > = {
    getRuntimeId: () => 'rt-test',
    registerSubscriptionCleanup: registry.register.bind(registry),
    registerOwnedSubscriptionCleanup: registry.registerOwned.bind(registry),
    cleanupSubscription: registry.cleanup.bind(registry),
    cleanupSubscriptionAndWait: registry.cleanupAndWait.bind(registry),
    cleanupSubscriptionsByPrefix: registry.cleanupByPrefix.bind(registry),
    cleanupSubscriptionsForConnection: registry.cleanupForConnection.bind(registry),
    cleanupSubscriptionIfOwnedByConnection: registry.cleanupIfOwnedByConnection.bind(registry),
    cleanupSubscriptionAndWaitIfOwnedByConnection:
      registry.cleanupAndWaitIfOwnedByConnection.bind(registry),
    getSubscriptionRegistrationVersion: registry.getRegistrationVersion.bind(registry),
    releaseSubscriptionByRequest: registry.releaseByRequest.bind(registry)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: unsubscribe handlers only invoke these runtime id and subscription-registry methods.
  return surface as unknown as OrcaRuntimeService
}

describe('unsubscribe RPC connection & prefix ownership', () => {
  beforeEach(() => {
    setRuntimeBrowserCommandsFactory(() => {
      throw new Error('browser commands factory should not be called by unsubscribe')
    })
  })

  afterEach(() => {
    setRuntimeBrowserCommandsFactory(null)
  })

  it('prevents cross-connection and cross-type subscription teardown across all unsubscribe RPCs', async () => {
    const registry = new RuntimeSubscriptionRegistry()
    const runtime = createRuntimeWithRegistry(registry)
    const dispatcher = new RpcDispatcher({
      runtime,
      methods: [
        ...NOTIFICATION_METHODS,
        ...ACCOUNT_METHODS,
        ...BROWSER_SCREENCAST_METHODS,
        ...FILE_METHODS,
        ...ORCA_ACCOUNT_METHODS,
        ...CLIENT_EVENT_METHODS
      ]
    })

    const victimInprocCleanup = vi.fn()
    const victimDesktopCleanup = vi.fn()
    const victimNotificationsCleanup = vi.fn()
    const victimAccountsCleanup = vi.fn()
    const victimOrcaAccountCleanup = vi.fn()
    const victimFilesCleanup = vi.fn()
    const victimScreencastCleanup = vi.fn()

    registry.register('runtime-client-events-inproc-1', victimInprocCleanup, undefined)
    registry.register(
      'runtime-client-events-desktop-renderer:1:1-1',
      victimDesktopCleanup,
      'desktop-renderer:1:1'
    )
    registry.register(
      'notifications-desktop-renderer:1:1-1',
      victimNotificationsCleanup,
      'desktop-renderer:1:1'
    )
    registry.register(
      'accounts-desktop-renderer:1:1-1',
      victimAccountsCleanup,
      'desktop-renderer:1:1'
    )
    registry.register(
      'orca-account-desktop-renderer:1:1-1',
      victimOrcaAccountCleanup,
      'desktop-renderer:1:1'
    )
    registry.register(
      'files-watch-desktop-renderer:1:1-1',
      victimFilesCleanup,
      'desktop-renderer:1:1'
    )
    registry.register('browser-screencast:page-1:nonce-1', victimScreencastCleanup, 'conn-owner')

    const callFrom = (connectionId: string | undefined, method: string, subscriptionId: string) =>
      dispatcher.dispatch(
        {
          id: `${method}:${subscriptionId}`,
          authToken: 'test-auth-token',
          method,
          params: { subscriptionId }
        },
        {
          connectionId,
          caller: DESKTOP_RPC_CALLER,
          callerScope: OWNER_RPC_CALLER_SCOPE
        }
      )

    // Cross-connection and cross-method attacks from an attacker socket must all be refused.
    const attacks: [string, string][] = [
      ['notifications.unsubscribe', 'runtime-client-events-inproc-1'],
      ['notifications.unsubscribe', 'notifications-desktop-renderer:1:1-1'],
      ['accounts.unsubscribe', 'runtime-client-events-inproc-1'],
      ['accounts.unsubscribe', 'accounts-desktop-renderer:1:1-1'],
      ['orcaAccount.unsubscribe', 'runtime-client-events-inproc-1'],
      ['orcaAccount.unsubscribe', 'orca-account-desktop-renderer:1:1-1'],
      ['files.unwatch', 'runtime-client-events-inproc-1'],
      ['files.unwatch', 'files-watch-desktop-renderer:1:1-1'],
      ['browser.screencast.unsubscribe', 'runtime-client-events-inproc-1'],
      ['browser.screencast.unsubscribe', 'browser-screencast:page-1:nonce-1']
    ]

    for (const [method, targetId] of attacks) {
      const response = await callFrom('conn-mobile-attacker', method, targetId)
      expect(response.ok, `${method}(${targetId}) should return ok`).toBe(true)
      if (response.ok) {
        expect(
          response.result,
          `${method}(${targetId}) must refuse cross-connection teardown`
        ).toEqual({ unsubscribed: false })
      }
    }

    // An in-process caller (connectionId === undefined) must NOT bypass ownership on a socket-owned subscription.
    expect(
      registry.cleanupIfOwnedByConnection('browser-screencast:page-1:nonce-1', undefined)
    ).toBe(false)
    const inprocScreencastAttack = await callFrom(
      undefined,
      'browser.screencast.unsubscribe',
      'browser-screencast:page-1:nonce-1'
    )
    expect(inprocScreencastAttack).toMatchObject({ ok: true, result: { unsubscribed: false } })

    expect(victimInprocCleanup).not.toHaveBeenCalled()
    expect(victimDesktopCleanup).not.toHaveBeenCalled()
    expect(victimNotificationsCleanup).not.toHaveBeenCalled()
    expect(victimAccountsCleanup).not.toHaveBeenCalled()
    expect(victimOrcaAccountCleanup).not.toHaveBeenCalled()
    expect(victimFilesCleanup).not.toHaveBeenCalled()
    expect(victimScreencastCleanup).not.toHaveBeenCalled()

    // Invariance: legitimate same-connection unsubscribes still succeed and await files.unwatch teardown.
    let filesTeardownResolved = false
    registry.register(
      'files-watch-conn-file-1',
      async () => {
        await Promise.resolve()
        filesTeardownResolved = true
      },
      'conn-file'
    )
    expect(await callFrom('conn-file', 'files.unwatch', 'files-watch-conn-file-1')).toMatchObject({
      ok: true,
      result: { unsubscribed: true }
    })
    expect(filesTeardownResolved).toBe(true)

    expect(
      await callFrom(
        'desktop-renderer:1:1',
        'notifications.unsubscribe',
        'notifications-desktop-renderer:1:1-1'
      )
    ).toMatchObject({ ok: true, result: { unsubscribed: true } })
    expect(victimNotificationsCleanup).toHaveBeenCalledTimes(1)

    expect(
      await callFrom(
        'desktop-renderer:1:1',
        'accounts.unsubscribe',
        'accounts-desktop-renderer:1:1-1'
      )
    ).toMatchObject({ ok: true, result: { unsubscribed: true } })
    expect(victimAccountsCleanup).toHaveBeenCalledTimes(1)

    expect(
      await callFrom(
        'desktop-renderer:1:1',
        'orcaAccount.unsubscribe',
        'orca-account-desktop-renderer:1:1-1'
      )
    ).toMatchObject({ ok: true, result: { unsubscribed: true } })
    expect(victimOrcaAccountCleanup).toHaveBeenCalledTimes(1)

    expect(
      await callFrom(
        'conn-owner',
        'browser.screencast.unsubscribe',
        'browser-screencast:page-1:nonce-1'
      )
    ).toMatchObject({ ok: true, result: { unsubscribed: true } })
    expect(victimScreencastCleanup).toHaveBeenCalledTimes(1)
  })
})
