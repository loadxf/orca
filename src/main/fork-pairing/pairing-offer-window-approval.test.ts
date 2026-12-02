// Decision 40: `orca pair` and anything else outside the window get no pairing link without a click.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { OrcaRuntimeService } from '../runtime/orca-runtime'
import { OrcaRuntimeRpcServer } from '../runtime/rpc/server/runtime-rpc'
import { windowPairingOfferApproval } from './pairing-offer-window-approval'

// `orca pair`'s own request, over the owner-token socket the local CLI holds.
class OwnerOffers extends OrcaRuntimeRpcServer {
  async ownerCreate(scope: 'mobile' | 'runtime'): Promise<unknown> {
    const reply = await this.handleMessage(
      JSON.stringify({
        id: `pair-${scope}`,
        authToken: this.authToken,
        method: 'pairing.createOffer',
        params: { scope, address: '127.0.0.1' }
      })
    )
    return reply && 'result' in reply ? reply.result : reply
  }
}

async function withServer(run: (server: OwnerOffers) => Promise<void>): Promise<void> {
  const userDataPath = mkdtempSync(join(tmpdir(), 'orca-pairing-window-approval-'))
  const server = new OwnerOffers({
    runtime: new OrcaRuntimeService(),
    userDataPath,
    enableWebSocket: true,
    wsPort: 0
  })
  await server.start()
  try {
    await run(server)
  } finally {
    await server.stop()
    rmSync(userDataPath, { recursive: true, force: true })
  }
}

describe('a pairing link asked for outside the Orca window', () => {
  it('is not made, and leaves no credential, when nobody clicks in the window', async () => {
    await withServer(async (server) => {
      // No window to ask in (hidden, minimized or closed): nobody can click, so nothing is made.
      server.setPairingOfferApproval(windowPairingOfferApproval(() => null))
      for (const scope of ['runtime', 'mobile'] as const) {
        const offer = await server.ownerCreate(scope)
        expect(offer).toMatchObject({ available: false, reason: 'pairing_needs_window_click' })
      }
      expect(server.getDeviceRegistry()!.listDevices()).toEqual([])
    })
  })

  it('is made once the window allows it', async () => {
    await withServer(async (server) => {
      server.setPairingOfferApproval(async () => null)
      const offer = await server.ownerCreate('runtime')
      expect(offer).toMatchObject({ available: true, scope: 'runtime' })
      const deviceId =
        typeof offer === 'object' && offer !== null && 'deviceId' in offer
          ? String(offer.deviceId)
          : ''
      expect(server.getDeviceRegistry()!.getDevice(deviceId)?.scope).toBe('runtime')
    })
  })
})
