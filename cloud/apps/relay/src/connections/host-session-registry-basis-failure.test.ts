import { afterEach, describe, expect, it } from 'vitest'
import { createHash, createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import nacl from 'tweetnacl'
import WebSocket from 'ws'
import { RELAY_CLOSE_CODE } from '@orca-cloud/relay-contract/close-codes'
import {
  buildHostProofMacInput,
  HOST_CHALLENGE_PLAINTEXT_DOMAIN
} from '@orca-cloud/relay-contract/host-proof-transcript'
import { loadRelayConfig } from '../config.js'
import { hashCredential } from '../credentials/credential-store.js'
import { openInMemoryRelayDatabase, type RelayDatabase } from '../database/database.js'
import { createRelayServer } from '../relay-server.js'

function waitForOpen(socket: WebSocket): Promise<void> {
  if (socket.readyState === WebSocket.OPEN) return Promise.resolve()
  return new Promise((resolve, reject) => {
    socket.once('open', () => resolve())
    socket.once('error', reject)
  })
}

function nextJsonFrame(socket: WebSocket, timeoutMs = 2_000): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('message', onMessage)
      reject(new Error('timed out waiting for WebSocket JSON frame'))
    }, timeoutMs)
    const onMessage = (raw: WebSocket.RawData): void => {
      clearTimeout(timer)
      resolve(JSON.parse(raw.toString()) as Record<string, unknown>)
    }
    socket.once('message', onMessage)
  })
}

function waitForClose(
  socket: WebSocket,
  timeoutMs = 2_000
): Promise<{ code: number; reason: string }> {
  if (socket.readyState === WebSocket.CLOSED) return Promise.resolve({ code: 0, reason: '' })
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('close', onClose)
      reject(new Error('timed out waiting for WebSocket close'))
    }, timeoutMs)
    const onClose = (code: number, reason: Buffer): void => {
      clearTimeout(timer)
      resolve({ code, reason: reason.toString('utf8') })
    }
    socket.once('close', onClose)
  })
}

function relayHostIdFromPublicKey(publicKey: Uint8Array): string {
  return createHash('sha256').update(publicKey).digest('base64url').slice(0, 16)
}

function solveHostChallenge(
  hostSecretKey: Uint8Array,
  challenge: {
    challengeId: string
    relayEphemeralPublicKeyB64: string
    nonceB64: string
    ciphertextB64: string
  }
): string {
  const opened = nacl.box.open(
    Buffer.from(challenge.ciphertextB64, 'base64'),
    Buffer.from(challenge.nonceB64, 'base64'),
    Buffer.from(challenge.relayEphemeralPublicKeyB64, 'base64'),
    hostSecretKey
  )
  if (!opened) throw new Error('failed to open host challenge')
  const prefix = Buffer.from(`${HOST_CHALLENGE_PLAINTEXT_DOMAIN}\0`, 'utf8')
  const transcriptLen = new DataView(
    opened.buffer,
    opened.byteOffset + prefix.byteLength,
    4
  ).getUint32(0, false)
  const transcriptStart = prefix.byteLength + 4
  const transcript = opened.subarray(transcriptStart, transcriptStart + transcriptLen)
  const challengeSecret = opened.subarray(transcriptStart + transcriptLen)
  return createHmac('sha256', challengeSecret)
    .update(buildHostProofMacInput(transcript))
    .digest('base64')
}

function wrapFaultyDatabase(
  base: RelayDatabase,
  shouldFail: (sql: string) => boolean
): RelayDatabase {
  const wrapTx = (tx: RelayDatabase): RelayDatabase => ({
    dialect: tx.dialect,
    query: async (sql, params) => {
      if (shouldFail(sql)) throw new Error('simulated postgres failure')
      return await tx.query(sql, params)
    },
    queryLocked: async (sql, params, options) => {
      if (shouldFail(sql)) throw new Error('simulated postgres failure')
      return await tx.queryLocked(sql, params, options)
    },
    transaction: async (operation) =>
      await tx.transaction(async (nested) => await operation(wrapTx(nested))),
    close: async () => await tx.close()
  })
  return wrapTx(base)
}

describe('HostSessionRegistry acceptHostData basis persistence failure cleanup', () => {
  const cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!()
    }
  })

  async function startFixture(shouldFail: (sql: string) => boolean) {
    const { publicKey: jwtPublicKey, privateKey: jwtPrivateKey } = await generateKeyPair('ES256')
    const publicJwk = await exportJWK(jwtPublicKey)
    publicJwk.kid = 'test-key'
    publicJwk.alg = 'ES256'
    publicJwk.use = 'sig'
    const jwksServer = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ keys: [publicJwk] }))
    })
    await new Promise<void>((resolve) => jwksServer.listen(0, '127.0.0.1', resolve))
    const jwksPort = (jwksServer.address() as AddressInfo).port

    const baseDb = await openInMemoryRelayDatabase()
    const database = wrapFaultyDatabase(baseDb, shouldFail)
    const config = loadRelayConfig({
      ORCA_RELAY_PUBLIC_URL: 'http://127.0.0.1:8080',
      ORCA_RELAY_CELL_URL: 'http://127.0.0.1:8080',
      ORCA_RELAY_AUTH_ISSUER: 'https://auth.example.test',
      ORCA_RELAY_JWKS_URL: `http://127.0.0.1:${jwksPort}/jwks.json`,
      ORCA_RELAY_ASSIGNMENT_SIGNING_KEY: '0123456789abcdef0123456789abcdef',
      ORCA_RELAY_ROLE: 'combined',
      ORCA_RELAY_CELL_ID: 'combined-test',
      ORCA_RELAY_CELL_CONNECTION_HARD_CAP: '600',
      ORCA_RELAY_CELL_CONNECTION_UNOBSERVED_BOUND: '10',
      ORCA_RELAY_ADMIN_AUDIENCE: 'https://admin.example.test',
      ORCA_RELAY_DEPLOY_SERVICE_ACCOUNT: 'deploy@example.test'
    })
    const relay = createRelayServer(config, database, {
      connectionLedgerLimits: { hardCap: 20, controlReserve: 4 }
    })
    await new Promise<void>((resolve) => relay.server.listen(0, '127.0.0.1', resolve))
    const relayPort = (relay.server.address() as AddressInfo).port
    const sockets: WebSocket[] = []

    cleanups.push(async () => {
      for (const ws of sockets) ws.terminate()
      if ('closeAllConnections' in relay.server) relay.server.closeAllConnections()
      await new Promise<void>((resolve) => relay.server.close(() => resolve()))
      jwksServer.closeAllConnections?.()
      await new Promise<void>((resolve) => jwksServer.close(() => resolve()))
      await baseDb.close()
    })

    const hostKeyPair = nacl.box.keyPair()
    const hostId = relayHostIdFromPublicKey(hostKeyPair.publicKey)
    const userId = 'user-1'
    const token = await new SignJWT({
      prof: 'prof-1',
      relayHostId: hostId,
      purpose: 'host-control'
    })
      .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
      .setSubject(userId)
      .setIssuer(config.authIssuer)
      .setAudience(config.authAudience)
      .setExpirationTime('10m')
      .sign(jwtPrivateKey)

    const control = new WebSocket(`ws://127.0.0.1:${relayPort}/v1/host/control`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    sockets.push(control)
    await waitForOpen(control)

    const challengePromise = nextJsonFrame(control)
    control.send(
      JSON.stringify({
        type: 'host-hello',
        v: 1,
        relayHostId: hostId,
        assignmentEpoch: 1,
        hostPublicKeyB64: Buffer.from(hostKeyPair.publicKey).toString('base64'),
        appVersion: '1.0.0-test'
      })
    )
    const challenge = await challengePromise
    expect(challenge.type).toBe('host-challenge')

    const ackPromise = nextJsonFrame(control)
    control.send(
      JSON.stringify({
        type: 'host-challenge-ack',
        challengeId: challenge.challengeId,
        proofB64: solveHostChallenge(hostKeyPair.secretKey, {
          challengeId: String(challenge.challengeId),
          relayEphemeralPublicKeyB64: String(challenge.relayEphemeralPublicKeyB64),
          nonceB64: String(challenge.nonceB64),
          ciphertextB64: String(challenge.ciphertextB64)
        })
      })
    )
    const helloAck = await ackPromise
    expect(helloAck.type).toBe('host-hello-ack')
    const generation = Number(helloAck.generation)

    return { baseDb, relay, relayPort, sockets, control, hostId, userId, generation }
  }

  it('rejects and closes the phone socket and releases ledger reservation when basis persistence and failReservation both fail', async () => {
    let dbOutage = false
    const { relay, relayPort, sockets, control, hostId, userId, generation } = await startFixture(
      () => dbOutage
    )

    const invite = await relay.store.createInvite({ userId, relayHostId: hostId }, 'device-1')
    const connOpenPromise = nextJsonFrame(control)

    const phone = new WebSocket(`ws://127.0.0.1:${relayPort}/v1/connect/${hostId}`)
    sockets.push(phone)
    await waitForOpen(phone)
    const phoneHelloPromise = nextJsonFrame(phone, 1_500)
    const phoneClosePromise = waitForClose(phone, 1_500)
    phone.send(
      JSON.stringify({
        type: 'relay-auth',
        v: 1,
        mode: 'connect',
        credential: invite.inviteToken
      })
    )

    const connOpen = await connOpenPromise
    expect(connOpen.type).toBe('conn-open')
    const connId = String(connOpen.connId)
    const connTicket = String(connOpen.connTicket)

    // Simulate a full database outage right before host data attaches:
    // both recordConnectionBasis and failReservation reject.
    dbOutage = true

    const hostData = new WebSocket(`ws://127.0.0.1:${relayPort}/v1/host/data/${connId}`)
    sockets.push(hostData)
    await waitForOpen(hostData)
    const hostDataClosePromise = waitForClose(hostData, 1_500)
    hostData.send(
      JSON.stringify({
        type: 'host-data-auth',
        v: 1,
        connTicket,
        generation
      })
    )

    const hostDataClose = await hostDataClosePromise
    expect(hostDataClose.code).toBe(RELAY_CLOSE_CODE.LIMIT_EXCEEDED)
    // Reservation must already be released before hostData's close triggers dataUpgrade.release().
    expect(relay.runtimeCounts().reservedConnectionUnits).toBe(0)

    // Phone must receive relay-hello { ok: false, code: 4429 } and close rather than hanging open.
    const [phoneHello, phoneClose] = await Promise.all([phoneHelloPromise, phoneClosePromise])
    expect(phoneHello).toEqual({
      type: 'relay-hello',
      ok: false,
      code: RELAY_CLOSE_CODE.LIMIT_EXCEEDED
    })
    expect(phoneClose.code).toBe(RELAY_CLOSE_CODE.LIMIT_EXCEEDED)

    await new Promise((resolve) => setTimeout(resolve, 30))
    const counts = relay.runtimeCounts()
    expect(counts.reservedConnectionUnits).toBe(0)
    expect(counts.inFlightConnections).toBe(0)
    expect(counts.totalConnections).toBe(1)
    expect(counts.enforcedConnectionUnits).toBe(1)
    expect(counts.splices).toBe(0)
    expect(counts.pendingSplices).toBe(0)
  })

  it('preserves happy-path invite splice and ledger accounting when database is healthy', async () => {
    const { relay, relayPort, sockets, control, hostId, userId, generation } = await startFixture(
      () => false
    )

    const invite = await relay.store.createInvite({ userId, relayHostId: hostId }, 'device-3')
    const connOpenPromise = nextJsonFrame(control)

    const phone = new WebSocket(`ws://127.0.0.1:${relayPort}/v1/connect/${hostId}`)
    sockets.push(phone)
    await waitForOpen(phone)
    const phoneHelloPromise = nextJsonFrame(phone, 1_500)
    phone.send(
      JSON.stringify({
        type: 'relay-auth',
        v: 1,
        mode: 'connect',
        credential: invite.inviteToken
      })
    )

    const connOpen = await connOpenPromise
    const hostData = new WebSocket(`ws://127.0.0.1:${relayPort}/v1/host/data/${String(connOpen.connId)}`)
    sockets.push(hostData)
    await waitForOpen(hostData)
    hostData.send(
      JSON.stringify({
        type: 'host-data-auth',
        v: 1,
        connTicket: String(connOpen.connTicket),
        generation
      })
    )

    const phoneHello = await phoneHelloPromise
    expect(phoneHello).toMatchObject({
      type: 'relay-hello',
      ok: true,
      credentialKind: 'invite'
    })
    const counts = relay.runtimeCounts()
    expect(counts.reservedConnectionUnits).toBe(0)
    expect(counts.splices).toBe(1)
    expect(counts.totalConnections).toBe(3)
    expect(counts.enforcedConnectionUnits).toBe(3)
  })

  it('still cools down the invite and releases ledger reservation when only recordConnectionBasis fails', async () => {
    const { baseDb, relay, relayPort, sockets, control, hostId, userId, generation } =
      await startFixture((sql) => sql.includes('INSERT INTO relay_connection_bases'))

    const invite = await relay.store.createInvite({ userId, relayHostId: hostId }, 'device-2')
    const connOpenPromise = nextJsonFrame(control)

    const phone = new WebSocket(`ws://127.0.0.1:${relayPort}/v1/connect/${hostId}`)
    sockets.push(phone)
    await waitForOpen(phone)
    const phoneHelloPromise = nextJsonFrame(phone, 1_500)
    const phoneClosePromise = waitForClose(phone, 1_500)
    phone.send(
      JSON.stringify({
        type: 'relay-auth',
        v: 1,
        mode: 'connect',
        credential: invite.inviteToken
      })
    )

    const connOpen = await connOpenPromise
    const hostData = new WebSocket(`ws://127.0.0.1:${relayPort}/v1/host/data/${String(connOpen.connId)}`)
    sockets.push(hostData)
    await waitForOpen(hostData)
    const hostDataClosePromise = waitForClose(hostData, 1_500)
    hostData.send(
      JSON.stringify({
        type: 'host-data-auth',
        v: 1,
        connTicket: String(connOpen.connTicket),
        generation
      })
    )

    expect((await hostDataClosePromise).code).toBe(RELAY_CLOSE_CODE.LIMIT_EXCEEDED)
    expect(await phoneHelloPromise).toEqual({
      type: 'relay-hello',
      ok: false,
      code: RELAY_CLOSE_CODE.LIMIT_EXCEEDED
    })
    expect((await phoneClosePromise).code).toBe(RELAY_CLOSE_CODE.LIMIT_EXCEEDED)

    // Allow best-effort failReservation transaction to commit and close handlers to settle.
    await new Promise((resolve) => setTimeout(resolve, 50))
    const rows = await baseDb.query(
      `SELECT state FROM relay_invites WHERE token_hash = ?`,
      [hashCredential(invite.inviteToken)]
    )
    expect(rows[0]).toMatchObject({ state: 'cooldown' })
    expect(relay.runtimeCounts().reservedConnectionUnits).toBe(0)
    expect(relay.runtimeCounts().enforcedConnectionUnits).toBe(1)
  })
})
