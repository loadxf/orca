import { beforeEach, expect, it, vi } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { getRuntimeDesktopSurface } from '../runtime/construction/runtime-desktop-surface'
import { waitingAsks } from './assistant-ask-store'
import { BotItemsStore } from '../bots/bot-items-store'
import type { BotItemsRemote } from '../bots/bot-items-ops'
import { takeWillyCommentMail } from './willy-owner-item-input'
import { botItemMailId, sendBotItemMail } from '../runtime/rpc/methods/bots-items-mail'
import { resolveBotLaunchSelection } from '../runtime/rpc/methods/bot-launch-selection'
import { noteWillyDelegatedInput } from './assistant-owner-input'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { willyDelegation } from './willy-delegation'
import { randomUUID } from 'node:crypto'
import { isPathInsideOrEqual } from '../../shared/file-access/cross-platform-path'
import { botHomeFolder, localBotHomeFilesystem } from '../bots/bot-home'
import {
  approvedSoulRevision,
  canonicalBotHome,
  establishApprovedBotSouls,
  registerSeededBotSoul,
  saveApprovedBotSoul,
  soulRequestHash
} from '../bots/bot-approved-soul'
import { readBotPreamble } from '../bots/bot-preamble'
import { createBotTurnContext } from '../bots/bot-turn-context'
import { HELD_BOT_RULES } from '../bots/bot-turn-rules.test-fixture'
import { loadActiveForkStore } from '../fork-store/fork-store'
import { assistantChatTainted, taintChat } from './assistant-always-allow'
import { applyWindowOwnerRule } from '../fork-pairing/owner-rule'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { readRegularFileVersion } from '../filesystem/scoped-atomic-file-replacement'
import { structuredAgentSessionMessageSendMutation } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import { DESKTOP_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { markAssistant } from './assistant-mark'
import { readWillyAudit } from './willy-owner-authority'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { openPhoneReviewFixture } from './assistant-phone-review.test-fixture'
import {
  WILLY,
  FOREMAN,
  foreman,
  willy,
  runtime,
  db,
  profile,
  store,
  call,
  tokens,
  sendMessage,
  assistantAskIpc,
  ownerMessage,
  turn
} from './assistant-owner-chat-rpc.test-fixture'

const assistant = { ...willy, id: WILLY_BOT_ID }
const recipient = {
  ...foreman,
  folder: 'fixture-foreman',
  id: 'c6dd104d-0453-41b5-bca3-6b187e401e68'
}
const limits = {
  level: 'off',
  quietFrom: 23,
  quietUntil: 6,
  messagesPerDay: 0,
  routineRunsPerDay: 0,
  reviewRunsPerDay: 0
}

beforeEach(() => {
  markAssistant(store, WILLY_BOT_ID)
  const bots = [assistant, recipient]
  vi.mocked(runtime.bots.list).mockReturnValue(bots)
  installForkSessionBots({ bots: () => bots, db: () => runtime.getExistingOrchestrationDb() })
  forkCallerTokens.revokeSession(WILLY)
  tokens.set(WILLY, forkCallerTokens.mint({ botId: WILLY_BOT_ID, sessionId: WILLY, agent: false }))
  forkCallerTokens.revokeSession(FOREMAN)
  tokens.set(
    FOREMAN,
    forkCallerTokens.mint({ botId: recipient.id, sessionId: FOREMAN, agent: false })
  )
})

async function sendFromWindow(verified: boolean) {
  expect(
    await call(
      'agentSession.send',
      sendMessage(WILLY),
      undefined,
      DESKTOP_RPC_CALLER,
      undefined,
      undefined,
      verified ? 'window' : undefined
    )
  ).toMatchObject({ ok: true, result: { ok: true } })
}

function botCall(method: string, params: unknown, session = WILLY) {
  return call(method, params, session, undefined, undefined, undefined, 'socket')
}

it('pins legacy and approved SOUL across launch, a running turn and a store reload', async () => {
  for (const bot of [assistant, recipient]) {
    const folder = botHomeFolder(bot)
    expect(isPathInsideOrEqual(tmpdir(), folder)).toBe(true)
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'SOUL.md'), `Legacy ${bot.name}\n`)
  }
  await establishApprovedBotSouls([assistant, recipient])
  await sendFromWindow(true)
  const owner = assistantAskIpc()
  for (const bot of [assistant, recipient]) {
    const folder = botHomeFolder(bot)
    const file = join(folder, 'SOUL.md')
    await writeFile(file, 'Raw prelaunch instructions')
    const context = createBotTurnContext(localBotHomeFilesystem)
    const preamble = await readBotPreamble(localBotHomeFilesystem, bot, folder, (files) =>
      context.launched('fixture', bot.id, folder, files, true, HELD_BOT_RULES)
    )
    expect(preamble).toContain(`Legacy ${bot.name}`)
    expect(preamble).not.toContain('Raw prelaunch instructions')
    await writeFile(file, 'Raw midturn instructions')
    const next = await context.plan('fixture', ownerMessage)
    expect(next?.text ?? '').not.toContain('Raw midturn instructions')
    const proposal = await botCall('bots.fork.proposeSoul', {
      botId: bot.id,
      soul: `Reviewed ${bot.name}`
    })
    expect(proposal).toMatchObject({ ok: true, result: { heldForOwner: expect.any(Object) } })
    expect(await readFile(file, 'utf8')).toBe('Raw midturn instructions')
    const ask = waitingAsks().find(({ method }) => method === 'bots.fork.proposeSoul')!
    expect(await owner('approveAsk', true, { id: ask.id, version: ask.fingerprint })).toMatchObject(
      { ok: true }
    )
    expect((await context.plan('fixture', ownerMessage))?.text).toContain(`Reviewed ${bot.name}`)
    await writeFile(file, 'Unapproved restart instructions')
  }
  await loadActiveForkStore('assistant-owner-rpc-fixture')
  await establishApprovedBotSouls([assistant, recipient])
  for (const bot of [assistant, recipient]) {
    const preamble = await readBotPreamble(localBotHomeFilesystem, bot, botHomeFolder(bot))
    expect(preamble).toContain(`Reviewed ${bot.name}`)
    expect(preamble).not.toContain('Unapproved restart instructions')
    expect(await readFile(join(botHomeFolder(bot), 'SOUL.md'), 'utf8')).toBe(
      'Unapproved restart instructions'
    )
  }
})

it('lets the trusted SOUL editor commit the submitted text and invalidates an earlier review', async () => {
  const folder = botHomeFolder(assistant)
  expect(isPathInsideOrEqual(tmpdir(), folder)).toBe(true)
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'SOUL.md'), 'Original\n')
  await establishApprovedBotSouls([assistant])
  await sendFromWindow(true)
  expect(
    await botCall('bots.fork.proposeSoul', { botId: assistant.id, soul: 'Earlier proposal' })
  ).toMatchObject({ ok: true })
  const ask = waitingAsks().find(({ method }) => method === 'bots.fork.proposeSoul')!
  const owner = assistantAskIpc()
  const edit = {
    botId: assistant.id,
    content: 'Original\n',
    revision: approvedSoulRevision(assistant.id),
    diskSignature: soulRequestHash('Original\n')
  }
  await expect(owner('saveSoul', false, edit)).rejects.toThrow('main Orca window')
  expect(await owner('saveSoul', true, edit)).toMatchObject({ ok: true })
  expect(await owner('approveAsk', true, { id: ask.id, version: ask.fingerprint })).toMatchObject({
    ok: false
  })
  expect(await readFile(join(folder, 'SOUL.md'), 'utf8')).toBe('Original\n')
})

it('reports unavailable approval storage before checking an editor write against disk', async () => {
  const folder = botHomeFolder(assistant)
  expect(isPathInsideOrEqual(tmpdir(), folder)).toBe(true)
  await mkdir(folder, { recursive: true })
  const file = join(folder, 'SOUL.md')
  await writeFile(file, 'Original\n')
  const flush = vi
    .spyOn(store, 'flush')
    .mockRejectedValueOnce(new Error('Synthetic storage failure'))
  await expect(establishApprovedBotSouls([assistant])).rejects.toThrow('Synthetic storage failure')
  const owner = assistantAskIpc()
  const edit = { botId: assistant.id, content: 'Reviewed\n', revision: null, diskSignature: null }
  await expect(owner('saveSoul', true, edit)).rejects.toThrow('approved SOUL store is unavailable')
  expect(await readFile(file, 'utf8')).toBe('Original\n')
  flush.mockRestore()
  await establishApprovedBotSouls([assistant])
})

it('presents the active SOUL separately from a disk draft and refuses stale reviewed revisions', async () => {
  const folder = botHomeFolder(assistant)
  const file = join(folder, 'SOUL.md')
  expect(isPathInsideOrEqual(tmpdir(), folder)).toBe(true)
  await mkdir(folder, { recursive: true })
  await writeFile(file, 'Approved starter\n')
  await establishApprovedBotSouls([assistant])
  await writeFile(file, 'Unapproved edit\n')
  const owner = assistantAskIpc()
  await expect(owner('readSoul', false, assistant.id)).rejects.toThrow('main Orca window')
  const revision = approvedSoulRevision(assistant.id)
  const signature = soulRequestHash('Unapproved edit\n')
  expect(await owner('readSoul', true, assistant.id)).toEqual({
    approved: { text: 'Approved starter\n', revision },
    disk: { text: 'Unapproved edit\n', signature },
    storeAvailable: true
  })
  expect(
    await owner('saveSoul', true, {
      botId: assistant.id,
      content: 'Unapproved edit\n',
      revision: null,
      diskSignature: signature
    })
  ).toMatchObject({ ok: false })
  expect(
    await owner('saveSoul', true, {
      botId: assistant.id,
      content: 'Reviewed final\n',
      revision,
      diskSignature: signature
    })
  ).toMatchObject({ ok: true })
  expect(await owner('readSoul', true, assistant.id)).toMatchObject({
    approved: { text: 'Reviewed final\n' },
    disk: { text: 'Reviewed final\n' }
  })
})

it('blocks a failed upgrade read until explicit review and retires an unpublished failed save', async () => {
  const home = botHomeFolder(assistant)
  const file = join(home, 'SOUL.md')
  expect(isPathInsideOrEqual(tmpdir(), home)).toBe(true)
  await mkdir(home, { recursive: true })
  // Invalid UTF-8 is a readable fault, not a known empty SOUL.
  await writeFile(file, Buffer.from([0xff]))
  await establishApprovedBotSouls([assistant])
  await expect(readBotPreamble(localBotHomeFilesystem, assistant, home)).rejects.toThrow(
    'Approved SOUL is unavailable'
  )
  await writeFile(file, 'Review after read repair\n')
  await establishApprovedBotSouls([assistant])
  expect(approvedSoulRevision(assistant.id)).toBeNull()
  const owner = assistantAskIpc()
  expect(
    await owner('saveSoul', true, {
      botId: assistant.id,
      content: 'Approved recovery\n',
      revision: null,
      diskSignature: soulRequestHash('Review after read repair\n')
    })
  ).toMatchObject({ ok: true })
  await expect(
    saveApprovedBotSoul({
      bot: assistant,
      home: await canonicalBotHome(assistant),
      text: 'Unpublished\n',
      expectedRevision: approvedSoulRevision(assistant.id),
      matchesDisk: (bytes) => bytes?.toString() === 'Approved recovery\n',
      assertStillRegistered: () => {
        throw new Error('Synthetic prepublication conflict')
      }
    })
  ).rejects.toThrow('Synthetic prepublication conflict')
  await writeFile(file, 'Unpublished\n')
  await loadActiveForkStore('assistant-owner-rpc-fixture')
  await establishApprovedBotSouls([assistant])
  expect(await owner('readSoul', true, assistant.id)).toMatchObject({
    approved: { text: 'Approved recovery\n' },
    disk: { text: 'Unpublished\n' }
  })
})

it('does not adopt a first-launch draft and recovers only the exact interrupted approved write', async () => {
  await establishApprovedBotSouls([])
  for (const bot of [assistant, recipient]) {
    const home = botHomeFolder(bot)
    expect(isPathInsideOrEqual(tmpdir(), home)).toBe(true)
    await mkdir(home, { recursive: true })
    await writeFile(join(home, 'SOUL.md'), 'Raw first-launch bytes\n')
  }
  await establishApprovedBotSouls([assistant, recipient])
  await expect(
    readBotPreamble(localBotHomeFilesystem, assistant, botHomeFolder(assistant))
  ).rejects.toThrow('Approved SOUL is unavailable')
  for (const bot of [assistant, recipient]) {
    await registerSeededBotSoul(bot.id, 'Trusted starter\n')
    expect(await readBotPreamble(localBotHomeFilesystem, bot, botHomeFolder(bot))).toContain(
      'Trusted starter'
    )
    const file = join(botHomeFolder(bot), 'SOUL.md')
    if (bot.id === assistant.id) {
      await writeFile(file, 'Justin reviewed this exact version\n')
    }
    store.write('bots.approvedSoul', bot.id, {
      approved: { revision: approvedSoulRevision(bot.id), text: 'Trusted starter\n' },
      pending: {
        revision: `approved-${bot.id}`,
        text: 'Justin reviewed this exact version\n',
        identity: (await readRegularFileVersion(file))?.identity
      }
    })
  }
  await store.flush()
  await loadActiveForkStore('assistant-owner-rpc-fixture')
  await establishApprovedBotSouls([assistant, recipient])
  expect(
    await readBotPreamble(localBotHomeFilesystem, assistant, botHomeFolder(assistant))
  ).toContain('Justin reviewed this exact version')
  expect(
    await readBotPreamble(localBotHomeFilesystem, recipient, botHomeFolder(recipient))
  ).toContain('Trusted starter')
  expect(await readFile(join(botHomeFolder(recipient), 'SOUL.md'), 'utf8')).toBe(
    'Raw first-launch bytes\n'
  )
})

it('retires prior taint only at a new verified provider opening and keeps Always Allow taint', async () => {
  await sendFromWindow(true)
  const settings = () => botCall('bots.fork.setAssistantLimits', { limits })
  expect(await settings()).toMatchObject({ ok: true })
  taintChat(WILLY, store)
  expect(await settings()).toMatchObject({ ok: false })
  await sendFromWindow(true)
  expect(await settings()).toMatchObject({ ok: true })
  expect(assistantChatTainted(WILLY, store)).toBe(true)
  taintChat(WILLY, store)
  expect(await settings()).toMatchObject({ ok: false })
})

it('keeps the legacy shared route for a marked phone while withholding verified proof', async () => {
  applyWindowOwnerRule((device) => device === 'review-phone')
  const register = vi.spyOn(runtime, 'addRepo').mockResolvedValue({
    id: 'fixture-phone',
    kind: 'folder',
    path: tmpdir(),
    displayName: 'Saved',
    badgeColor: '',
    addedAt: 1
  })
  await call('agentSession.send', sendMessage(WILLY), undefined, {
    kind: 'paired-device',
    deviceId: 'review-phone'
  })
  expect(await botCall('repo.add', { path: tmpdir(), kind: 'folder' })).toMatchObject({
    ok: true,
    result: { repo: { id: 'fixture-phone' } }
  })
  expect(register).toHaveBeenCalledOnce()
  expect(await botCall('bots.fork.setAssistantLimits', { limits })).toMatchObject({ ok: false })
  expect(readWillyAudit()).toHaveLength(0)
})

it('keeps authenticated desktop input with a picked skill on the legacy shared route', async () => {
  const register = vi.spyOn(runtime, 'addRepo').mockResolvedValue({
    id: 'fixture-skilled-composer',
    kind: 'folder',
    path: tmpdir(),
    displayName: 'Saved',
    badgeColor: '',
    addedAt: 1
  })
  const { clientOperationId, expectedRuntimeFence } = sendMessage(WILLY).envelope
  const rich = structuredAgentSessionMessageSendMutation({
    sessionId: WILLY,
    clientOperationId,
    expectedRuntimeFence: expectedRuntimeFence ?? 1,
    body: {
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: 'Set up the local project using $fixture.' }],
      skills: [{ name: 'fixture', path: join(tmpdir(), 'skills/fixture/SKILL.md') }]
    }
  })
  expect(
    await call(
      'agentSession.send',
      rich,
      undefined,
      DESKTOP_RPC_CALLER,
      undefined,
      undefined,
      'window'
    )
  ).toMatchObject({ ok: true, result: { ok: true } })
  expect(await botCall('repo.add', { path: tmpdir(), kind: 'folder' })).toMatchObject({
    ok: true,
    result: { repo: { id: 'fixture-skilled-composer' } }
  })
  expect(register).toHaveBeenCalledOnce()
  expect(await botCall('bots.fork.setAssistantLimits', { limits })).toMatchObject({ ok: false })
  expect(readWillyAudit()).toHaveLength(0)
})

it('will not bind a verified turn using a matching owner receipt from a previous host process', async () => {
  turn.receiptIncarnation = 'past-process-incarnation'
  await sendFromWindow(true)
  expect(await botCall('bots.fork.setAssistantLimits', { limits })).toMatchObject({ ok: false })
  expect(readWillyAudit()).toHaveLength(0)
  delete turn.receiptIncarnation
  await sendFromWindow(true)
  expect(await botCall('bots.fork.setAssistantLimits', { limits })).toMatchObject({ ok: true })
})

it('keeps ordinary cross-bot pause and refuses ordinary launch changes', async () => {
  const target = { ...recipient, id: '54fade21-fce0-4f66-a89c-68ce9550222a', chatSessionId: null }
  const bots = [assistant, recipient, target]
  vi.mocked(profile.getBots).mockReturnValue(bots)
  vi.mocked(runtime.bots.list).mockReturnValue(bots)
  expect(
    await botCall('bots.update', { botId: target.id, updates: { paused: true } }, FOREMAN)
  ).toMatchObject({ ok: true, result: { bot: { id: target.id, paused: true } } })
  expect(
    await botCall('bots.update', { botId: target.id, updates: { launch: null } }, FOREMAN)
  ).toMatchObject({ ok: false })
})

it('applies settings directly and requires the exact trusted approval for each SOUL draft', async () => {
  await sendFromWindow(true)
  const owner = assistantAskIpc()
  await owner('writeAlwaysAllow', true, { 'change-bot': { on: true, only: [] } })
  const applied = await botCall('bots.fork.setAssistantLimits', { limits })
  expect(applied, JSON.stringify(applied)).toMatchObject({
    ok: true,
    result: { limits: { level: 'off' } }
  })
  for (const bot of [assistant, recipient]) {
    const home = botHomeFolder(bot)
    expect(isPathInsideOrEqual(tmpdir(), home)).toBe(true)
    await mkdir(home, { recursive: true })
    const path = join(home, 'SOUL.md')
    await writeFile(path, 'Before review\n')
    const queued = await botCall('bots.fork.proposeSoul', {
      botId: bot.id,
      soul: 'Private test instructions'
    })
    expect(queued).toMatchObject({
      ok: true,
      result: { heldForOwner: { askId: expect.any(String) } }
    })
    const ask = waitingAsks().find(({ method }) => method === 'bots.fork.proposeSoul')!
    const exact = {
      id: ask.id,
      version: ask.fingerprint,
      scope: { hostId: 'local', sessionId: WILLY }
    }
    const homeReview = { ...exact, scope: { hostId: 'local', botId: assistant.id } }
    expect(await owner('listAsks', true, exact.scope)).toMatchObject([{ id: ask.id }])
    expect(await owner('listAsks', true, homeReview.scope)).toMatchObject([{ id: ask.id }])
    expect(await owner('listAsks', true, exact.scope, false)).toEqual([])
    expect(await readFile(path, 'utf8')).toBe('Before review\n')
    expect(await owner('approveAsk', false, exact)).toMatchObject({ ok: false })
    expect(await owner('approveAsk', true, exact, false)).toMatchObject({ ok: false })
    expect(await owner('approveAsk', true, { ...exact, version: 'wrong' })).toMatchObject({
      ok: false
    })
    for (const scope of [
      undefined,
      { hostId: 'local', sessionId: FOREMAN },
      { hostId: 'local', botId: recipient.id },
      { hostId: 'runtime:elsewhere', sessionId: WILLY }
    ]) {
      expect(await owner('approveAsk', true, { ...exact, scope })).toMatchObject({ ok: false })
    }
    const phone = openPhoneReviewFixture()
    expect(await phone.read()).toMatchObject({ ok: true, result: true })
    expect(
      await phone.server.request('forkBots:approveAsk', phone.owner.token, { params: exact })
    ).toMatchObject({ ok: false })
    expect(await readFile(path, 'utf8')).toBe('Before review\n')
    const decisions = await Promise.all([
      owner('approveAsk', true, exact),
      owner('approveAsk', true, homeReview)
    ])
    expect(decisions).toEqual([{ ok: true }, { ok: false, message: expect.any(String) }])
    expect(await phone.read()).toMatchObject({ ok: true, result: false })
    expect(await readFile(path, 'utf8')).toBe('Private test instructions\n')
    expect(await owner('approveAsk', true, exact)).toMatchObject({ ok: false })
  }
  expect(
    await botCall('bots.fork.setAssistantAlwaysAllow', { kind: 'change-bot', on: true })
  ).toMatchObject({ ok: false })
  const audit = readWillyAudit()
  expect(audit).toHaveLength(5)
  expect(
    audit.every(
      (row) => row.actor === WILLY_BOT_ID && row.grantId === null && row.result === 'succeeded'
    )
  ).toBe(true)
  expect(JSON.stringify(audit)).not.toContain('Private test instructions')
  expect(new Set(audit.map(({ request }) => request)).size).toBe(1)
})

it('rejects a stale or declined SOUL draft without changing the file', async () => {
  await sendFromWindow(true)
  const home = botHomeFolder(assistant)
  expect(isPathInsideOrEqual(tmpdir(), home)).toBe(true)
  await mkdir(home, { recursive: true })
  const path = join(home, 'SOUL.md')
  await writeFile(path, 'Original\n')
  const owner = assistantAskIpc()
  const propose = (soul: string) => botCall('bots.fork.proposeSoul', { botId: assistant.id, soul })
  expect(await propose('Stale draft')).toMatchObject({ ok: true })
  const stale = waitingAsks().find(({ method }) => method === 'bots.fork.proposeSoul')!
  await writeFile(path, 'A later edit\n')
  expect(
    await owner('approveAsk', true, { id: stale.id, version: stale.fingerprint })
  ).toMatchObject({ ok: false })
  expect(await propose('Decline this one')).toMatchObject({ ok: true })
  const declined = waitingAsks().find(({ method }) => method === 'bots.fork.proposeSoul')!
  expect(await owner('declineAsk', true, { id: declined.id })).toMatchObject({ ok: true })
  expect(
    await owner('approveAsk', true, { id: declined.id, version: declined.fingerprint })
  ).toMatchObject({ ok: false })
  expect(await readFile(path, 'utf8')).toBe('A later edit\n')
})

it('lets verified Willy propose a delegation switch without changing it before owner approval', async () => {
  const owner = assistantAskIpc()
  const propose = (session?: typeof WILLY) =>
    botCall('bots.fork.proposeDelegationControl', { action: 'setEnabled', enabled: false }, session)
  expect(await propose(FOREMAN)).toMatchObject({ ok: false })
  await sendFromWindow(true)
  expect(await propose()).toMatchObject({
    ok: true,
    result: { heldForOwner: { askId: expect.any(String) } }
  })
  const ask = waitingAsks().find(({ method }) => method === 'bots.fork.proposeDelegationControl')!
  const approval = { id: ask.id, version: ask.fingerprint }
  expect(await owner('willyDelegation', true, undefined)).toMatchObject({ enabled: true })
  expect(await owner('approveAsk', true, approval, false)).toMatchObject({ ok: false })
  expect(await owner('approveAsk', true, approval)).toMatchObject({ ok: true })
  expect(await owner('willyDelegation', true, undefined)).toMatchObject({ enabled: false })
  expect(await owner('approveAsk', true, approval)).toMatchObject({ ok: false })
})

it('validates model and effort against the provider and keeps compatible launch options', async () => {
  const runtimeFixture = {
    structuredAgentModelCatalog: async () => ({
      read: async () => ({
        origin: 'probe' as const,
        fetchedAt: 1,
        models: [
          {
            id: 'claude-test',
            label: 'Fixture Claude',
            isDefault: true,
            efforts: [{ value: 'high', label: 'High' }]
          },
          {
            id: 'claude-alt',
            label: 'Fixture alternate',
            isDefault: false,
            efforts: [{ value: 'low', label: 'Low' }],
            supportsFastMode: true
          }
        ]
      })
    })
  }
  const bot = { ...recipient, launch: { model: 'claude-test', options: { fastMode: 'true' } } }
  await expect(
    resolveBotLaunchSelection(runtimeFixture, bot, { effort: 'high' })
  ).resolves.toMatchObject({
    model: 'claude-test',
    options: { fastMode: 'true', effort: 'high' }
  })
  await expect(
    resolveBotLaunchSelection(
      runtimeFixture,
      { ...bot, launch: { ...bot.launch, options: { ...bot.launch.options, effort: 'high' } } },
      { model: 'claude-alt' }
    )
  ).resolves.toEqual({ model: 'claude-alt', options: { fastMode: 'true' } })
  await expect(
    resolveBotLaunchSelection(runtimeFixture, bot, { effort: 'invalid' })
  ).rejects.toThrow(/effort listed/)
  await expect(
    resolveBotLaunchSelection(runtimeFixture, bot, { model: 'invalid' })
  ).rejects.toThrow(/model listed/)
  expect(
    await botCall(
      'bots.update',
      {
        botId: recipient.id,
        updates: {},
        launchSelection: { effort: 'high' }
      },
      FOREMAN
    )
  ).toMatchObject({ ok: false })
  const configured = { ...bot, notifications: { ...bot.notifications, needsPermission: true } }
  const bots = [assistant, configured]
  vi.mocked(runtime.bots.list).mockReturnValue(bots)
  vi.mocked(profile.getBots).mockReturnValue(bots)
  vi.spyOn(runtime, 'structuredAgentModelCatalog').mockResolvedValue(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the RPC only reads the provider listing.
    (await runtimeFixture.structuredAgentModelCatalog()) as unknown as NonNullable<
      Awaited<ReturnType<typeof runtime.structuredAgentModelCatalog>>
    >
  )
  await sendFromWindow(true)
  const result = await botCall('bots.update', {
    botId: configured.id,
    updates: {},
    launchSelection: { effort: 'high' }
  })
  expect(result, JSON.stringify(result)).toMatchObject({
    ok: true,
    result: {
      bot: {
        notifications: { needsPermission: true },
        launch: { model: 'claude-test', options: { fastMode: 'true', effort: 'high' } }
      }
    }
  })
})

it('requires the grant-bound provider input to apply one delegated SOUL and refuses forwarding', async () => {
  const host = getStructuredAgentSessionHost()
  const ledger = willyDelegation()
  if (!host || !ledger) {
    throw new Error('The fixture must install the structured host and fork store.')
  }
  const grant = ledger.create(
    'test-root',
    {
      kind: 'handoff',
      botId: recipient.id,
      messageId: 'test-handoff',
      sessionId: FOREMAN
    },
    'Set this bot’s SOUL.',
    [{ action: 'bot.soul', botId: recipient.id }]
  )
  expect(ledger.attach(grant, FOREMAN, () => true)).toBe(true)
  const body = {
    ...ownerMessage,
    typedBy: undefined,
    from: { kind: 'agent' as const, senders: [], orchestration: null }
  }
  const operationId = randomUUID()
  noteWillyDelegatedInput(FOREMAN, operationId, body, grant)
  const delivery = sendMessage(FOREMAN, false, undefined, operationId)
  await host.send({ callerKey: 'fixture-delivery' }, { ...delivery, body })
  expect(
    await botCall(
      'bots.fork.proposeSoul',
      {
        botId: WILLY_BOT_ID,
        soul: 'Wrong target'
      },
      FOREMAN
    )
  ).toMatchObject({ ok: false })
  expect(
    await botCall(
      'orchestration.send',
      {
        from: `orca_session_id:${FOREMAN}`,
        to: 'bot:Willy',
        type: 'handoff',
        subject: 'Forward',
        chat: 'new',
        delegation: [{ action: 'bot.soul', botId: recipient.id }]
      },
      FOREMAN
    )
  ).toMatchObject({ ok: false })
  const home = botHomeFolder(recipient)
  expect(isPathInsideOrEqual(tmpdir(), home)).toBe(true)
  await mkdir(home, { recursive: true })
  const apply = () =>
    botCall(
      'bots.fork.proposeSoul',
      {
        botId: recipient.id,
        soul: 'Delegated instructions'
      },
      FOREMAN
    )
  const applied = await apply()
  expect(applied, JSON.stringify(applied)).toMatchObject({ ok: true })
  expect(readWillyAudit().filter(({ delegation }) => !delegation)).toEqual([
    expect.objectContaining({
      grantId: grant.id,
      actor: recipient.id,
      result: 'succeeded'
    })
  ])
  expect(await apply()).toMatchObject({ ok: false })
  expect(
    await botCall(
      'bots.fork.proposeDelegationControl',
      { action: 'setEnabled', enabled: false },
      FOREMAN
    )
  ).toMatchObject({ ok: false })
})

it('rejects synthetic desktop replay, paired input, mixed turns, and ordinary bots at an owner gate', async () => {
  const edit = () => botCall('bots.fork.setAssistantLimits', { limits })
  await sendFromWindow(false)
  expect(await edit()).toMatchObject({ ok: false })
  await call('agentSession.send', sendMessage(WILLY), undefined, {
    kind: 'paired-device',
    deviceId: 'owners-phone'
  })
  expect(await edit()).toMatchObject({ ok: false })
  await sendFromWindow(true)
  expect(await call('bots.fork.setAssistantLimits', { limits }, WILLY)).toMatchObject({ ok: false })
  turn.steered = { ...ownerMessage, origin: 'connector', typedBy: undefined }
  expect(await edit()).toMatchObject({ ok: false })
  expect(await botCall('bots.fork.setAssistantLimits', { limits }, FOREMAN)).toMatchObject({
    ok: false
  })
  expect(readWillyAudit()).toEqual([])
})

it('keeps the delegation control on owner IPC', async () => {
  const invoke = assistantAskIpc()
  expect(await invoke('willyDelegation', false, false)).toBeNull()
  expect(await invoke('willyDelegation', true, undefined)).toMatchObject({ enabled: true })
  expect(await invoke('willyDelegation', true, false)).toMatchObject({ enabled: false })
  expect(await invoke('willyDelegation', false, true)).toBeNull()
  expect(await invoke('willyDelegation', true, undefined)).toMatchObject({ enabled: false })
})

it('sends only a bot-attributed navigation intent to the trusted renderer', async () => {
  const surface = getRuntimeDesktopSurface()
  // The trusted renderer is the external boundary. The method still performs real RPC admission.
  vi.spyOn(surface, 'trustedWindowId').mockReturnValue(42)
  const send = vi.spyOn(surface, 'sendToWindow').mockReturnValue(true)
  expect(await botCall('computer.openOrcaBotSettings', undefined, FOREMAN)).toMatchObject({
    ok: false
  })
  expect(send).not.toHaveBeenCalled()
  await sendFromWindow(true)
  expect(await botCall('computer.openOrcaBotSettings', undefined)).toMatchObject({
    ok: true,
    result: { requested: true }
  })
  expect(send).toHaveBeenCalledExactlyOnceWith(42, 'ui:openSettings', {
    kind: 'verified-assistant',
    botId: WILLY_BOT_ID
  })
})

it('attaches proof only to fresh, local owner comment mail and consumes that proof once', async () => {
  const items = BotItemsStore.open(':memory:')
  try {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the owner RPC awaits the same store calls a worker would make.
    vi.spyOn(runtime.botItems, 'store').mockReturnValue(items as unknown as BotItemsRemote)
    vi.spyOn(runtime.botItems, 'sendOwedMail').mockResolvedValue()
    vi.spyOn(runtime.botItems, 'changed').mockImplementation(() => {})
    const { uid } = items.add(
      {
        ownerBotId: WILLY_BOT_ID,
        chatId: WILLY,
        source: { kind: 'home', title: null },
        title: 'Test owner comment',
        status: 'working',
        links: []
      },
      { kind: 'bot', botId: WILLY_BOT_ID, chatId: WILLY }
    )
    for (const verified of [false, true]) {
      const requestId = verified ? 'verified-comment' : 'synthetic-comment'
      const posted = await call(
        'bots.items.owner.comment',
        { item: uid, text: 'Make the change.', requestId },
        undefined,
        DESKTOP_RPC_CALLER,
        undefined,
        undefined,
        verified ? 'window' : undefined
      )
      expect(posted, JSON.stringify(posted)).toMatchObject({ ok: true })
      const mail = items
        .owedMail(0)
        .mails.find(({ changes }) => changes.some(({ event }) => event.kind === 'commented'))
      expect(mail).toBeDefined()
      if (!mail) {
        throw new Error('Missing comment mail')
      }
      expect(await sendBotItemMail(runtime, mail)).toBe(true)
      const message = db.getMessageById(botItemMailId(mail.id))
      expect(message).toBeDefined()
      if (!message) {
        throw new Error('Missing stored comment mail')
      }
      expect(takeWillyCommentMail(db, message, FOREMAN)).toBeUndefined()
      if (verified) {
        expect(takeWillyCommentMail(db, message, WILLY)).toMatchObject({
          requestId: expect.stringContaining(uid)
        })
      }
      expect(takeWillyCommentMail(db, message, WILLY)).toBeUndefined()
      items.markMailSent(mail.changes.map(({ event }) => event.id))
    }
  } finally {
    items.dispose()
  }
})
