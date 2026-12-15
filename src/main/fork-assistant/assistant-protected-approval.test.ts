import { expect, it, vi } from 'vitest'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { isPathInsideOrEqual } from '../../shared/file-access/cross-platform-path'
import { botHomeFolder } from '../bots/bot-home'
import { approvedSoulRevision, establishApprovedBotSouls } from '../bots/bot-approved-soul'
import { loadForkStore } from '../fork-store/fork-store'
import { writePluginFileAtomically } from '../plugins/installation/plugin-atomic-file-write'
import { readAsks, waitingAsks } from './assistant-ask-store'
import { readWillyAudit } from './willy-owner-authority'
import { willyDelegation } from './willy-delegation'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { FOREMAN, assistantAskIpc, store } from './assistant-owner-chat-rpc.test-fixture'
import {
  assistant,
  recipient,
  botCall,
  sendFromWindow
} from './willy-owner-rpc-identity.test-fixture'

vi.mock(import('../plugins/installation/plugin-atomic-file-write'), async (importOriginal) => {
  const original = await importOriginal()
  return { ...original, writePluginFileAtomically: vi.fn(original.writePluginFileAtomically) }
})

it('releases a protected delegation claim when saving the pre-effect approval fails', async () => {
  const ledger = willyDelegation()!
  const grant = ledger.create(
    'approval-fixture',
    { kind: 'handoff', botId: recipient.id, messageId: 'approval-mail', sessionId: FOREMAN },
    'Set the fixture bot’s launch option',
    [{ action: 'bot.launch', botId: recipient.id }]
  )
  await sendFromWindow(true)
  expect(
    await botCall('bots.fork.proposeDelegationControl', { action: 'setEnabled', enabled: false })
  ).toMatchObject({ ok: true, result: { heldForOwner: expect.any(Object) } })
  const [ask] = waitingAsks(store)
  const decision = { id: ask.id, version: ask.fingerprint }
  const owner = assistantAskIpc()
  const version = ledger.policyVersion()
  const grants = ledger.list()
  const flush = vi
    .spyOn(store, 'flush')
    .mockRejectedValueOnce(new Error('Fixture cannot save approval'))
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  expect(flush).toHaveBeenCalled()
  expect(waitingAsks(store)).toMatchObject([{ id: ask.id, status: 'waiting' }])
  expect(ledger.enabled()).toBe(true)
  expect(ledger.policyVersion()).toBe(version)
  expect(ledger.list()).toEqual(grants)
  expect(ledger.current(grant)).toBe(true)

  await expect(owner('approveAsk', true, { ...decision, version: 'stale' })).resolves.toMatchObject(
    { ok: false }
  )
  await expect(owner('approveAsk', true, decision, false)).resolves.toMatchObject({ ok: false })
  await expect(owner('approveAsk', true, decision)).resolves.toEqual({ ok: true })
  expect(ledger.enabled()).toBe(false)
  expect(ledger.list()).toEqual([])
  expect(ledger.current(grant)).toBe(false)
  expect(
    readWillyAudit().filter(({ command }) => command === 'bots.fork.applyDelegationControl')
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ result: 'failed', actor: WILLY_BOT_ID }),
      expect.objectContaining({ result: 'succeeded', actor: WILLY_BOT_ID })
    ])
  )
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
})

it('leaves a delegation decision checkable when its applied outcome could not be saved', async () => {
  const ledger = willyDelegation()!
  await sendFromWindow(true)
  expect(
    await botCall('bots.fork.proposeDelegationControl', { action: 'setEnabled', enabled: false })
  ).toMatchObject({ ok: true })
  const [ask] = waitingAsks(store)
  const decision = {
    id: ask.id,
    version: ask.fingerprint,
    scope: { hostId: 'local', botId: WILLY_BOT_ID }
  }
  const owner = assistantAskIpc()
  const flush = store.flush.bind(store)
  const savingResult = Promise.withResolvers<void>()
  const failedResult = Promise.withResolvers<void>()
  vi.spyOn(store, 'flush')
    .mockImplementationOnce(flush)
    .mockImplementationOnce(flush)
    .mockImplementationOnce(() => {
      savingResult.resolve()
      return failedResult.promise
    })
  const applied = owner('approveAsk', true, decision)
  try {
    await savingResult.promise
    expect(ledger.enabled()).toBe(false)
    await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  } finally {
    failedResult.reject(new Error('Fixture cannot save the applied outcome'))
  }
  await expect(applied).resolves.toMatchObject({ ok: false, outcomeUnknown: true })
  expect(readAsks(store)).toMatchObject([{ id: ask.id, status: 'interrupted' }])
  expect(
    readWillyAudit().filter(({ command }) => command === 'bots.fork.applyDelegationControl')
  ).toMatchObject([{ result: 'pending', actor: WILLY_BOT_ID }])
  await store.flush()
  const reopened = await loadForkStore('assistant-owner-rpc-fixture')
  expect(readAsks(reopened)).toMatchObject([{ id: ask.id, status: 'interrupted' }])
  expect(reopened.read('assistant.delegation', 'enabled')).toBe(false)
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  await expect(owner('markAskChecked', true, decision)).resolves.toEqual({ ok: true })
  expect(readAsks(store)).toMatchObject([{ id: ask.id, status: 'checked' }])
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  expect(readWillyAudit().filter(({ command }) => command === 'delegation.switch')).toHaveLength(1)
})

it('keeps an approved SOUL effect single-use through pre-effect and outcome save errors', async () => {
  await sendFromWindow(true)
  const folder = botHomeFolder(assistant)
  expect(isPathInsideOrEqual(tmpdir(), folder)).toBe(true)
  await mkdir(folder, { recursive: true })
  const file = join(folder, 'SOUL.md')
  await writeFile(file, 'Before SOUL review\n')
  await establishApprovedBotSouls([assistant])
  const previousRevision = approvedSoulRevision(assistant.id)
  expect(
    await botCall('bots.fork.proposeSoul', { botId: assistant.id, soul: 'Reviewed SOUL text' })
  ).toMatchObject({ ok: true })
  const [ask] = waitingAsks(store)
  const decision = { id: ask.id, version: ask.fingerprint }
  const owner = assistantAskIpc()
  const flush = store.flush.bind(store)
  const save = vi
    .spyOn(store, 'flush')
    .mockRejectedValueOnce(new Error('Fixture cannot save approval'))
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  expect(waitingAsks(store)).toMatchObject([{ id: ask.id, status: 'waiting' }])
  expect(await readFile(file, 'utf8')).toBe('Before SOUL review\n')
  expect(approvedSoulRevision(assistant.id)).toBe(previousRevision)

  save
    .mockImplementationOnce(flush)
    .mockImplementationOnce(flush)
    .mockImplementationOnce(flush)
    .mockRejectedValueOnce(new Error('Fixture cannot save the applied SOUL outcome'))
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({
    ok: false,
    outcomeUnknown: true
  })
  expect(await readFile(file, 'utf8')).toBe('Reviewed SOUL text\n')
  const appliedRevision = approvedSoulRevision(assistant.id)
  expect(appliedRevision).not.toBe(previousRevision)
  expect(readAsks(store)).toMatchObject([{ id: ask.id, status: 'interrupted' }])
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  expect(approvedSoulRevision(assistant.id)).toBe(appliedRevision)
})

async function proposeSoul() {
  await sendFromWindow(true)
  const folder = botHomeFolder(assistant)
  expect(isPathInsideOrEqual(tmpdir(), folder)).toBe(true)
  await mkdir(folder, { recursive: true })
  const file = join(folder, 'SOUL.md')
  await writeFile(file, 'Before SOUL review\n')
  await establishApprovedBotSouls([assistant])
  expect(
    await botCall('bots.fork.proposeSoul', { botId: assistant.id, soul: 'Reviewed SOUL text' })
  ).toMatchObject({ ok: true })
  const [ask] = waitingAsks(store)
  return { file, folder, decision: { id: ask.id, version: ask.fingerprint } }
}

async function proposeDelegationSwitch() {
  await sendFromWindow(true)
  expect(
    await botCall('bots.fork.proposeDelegationControl', { action: 'setEnabled', enabled: false })
  ).toMatchObject({ ok: true })
  const [ask] = waitingAsks(store)
  return { id: ask.id, version: ask.fingerprint }
}

it('records a definite failed SOUL review when canonical home validation throws before publication', async () => {
  const { folder, decision } = await proposeSoul()
  const previous = approvedSoulRevision(assistant.id)
  const moved = `${folder}-moved`
  await rename(folder, moved)
  const owner = assistantAskIpc()
  const response = await owner('approveAsk', true, decision)
  expect(response).toMatchObject({ ok: false })
  expect(response).not.toHaveProperty('outcomeUnknown')
  expect(readAsks(store)).toMatchObject([{ id: decision.id, status: 'failed' }])
  expect(approvedSoulRevision(assistant.id)).toBe(previous)
  expect(await readFile(join(moved, 'SOUL.md'), 'utf8')).toBe('Before SOUL review\n')
  expect(
    readWillyAudit().filter(({ command }) => command === 'bots.fork.applyApprovedSoul')
  ).toMatchObject([{ actor: WILLY_BOT_ID, result: 'failed' }])
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
})

it('treats a SOUL write as unknown if its approved state cannot be confirmed after publication', async () => {
  const { file, decision } = await proposeSoul()
  const previous = approvedSoulRevision(assistant.id)
  const flush = store.flush.bind(store)
  vi.spyOn(store, 'flush')
    .mockImplementationOnce(flush)
    .mockImplementationOnce(flush)
    .mockRejectedValueOnce(new Error('Fixture cannot confirm the published SOUL state'))
  const owner = assistantAskIpc()
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({
    ok: false,
    outcomeUnknown: true
  })
  expect(readAsks(store)).toMatchObject([{ id: decision.id, status: 'interrupted' }])
  expect(await readFile(file, 'utf8')).toBe('Reviewed SOUL text\n')
  const appliedRevision = approvedSoulRevision(assistant.id)
  expect(appliedRevision).not.toBe(previous)
  expect(
    readWillyAudit().filter(({ command }) => command === 'bots.fork.applyApprovedSoul')
  ).toMatchObject([{ actor: WILLY_BOT_ID, result: 'pending' }])
  await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  expect(approvedSoulRevision(assistant.id)).toBe(appliedRevision)
})

it.each([false, true])(
  'keeps SOUL staging failure uncertain only if its rollback also fails (%s)',
  async (rollbackFails) => {
    const { file, decision } = await proposeSoul()
    const previous = approvedSoulRevision(assistant.id)
    const flush = store.flush.bind(store)
    vi.spyOn(store, 'flush')
      .mockImplementationOnce(flush)
      .mockRejectedValueOnce(new Error('Fixture cannot save the staged identity'))
      .mockImplementationOnce(() =>
        rollbackFails ? Promise.reject(new Error('Fixture cannot save the rollback')) : flush()
      )
    const owner = assistantAskIpc()
    const response = await owner('approveAsk', true, decision)
    expect(response).toMatchObject({ ok: false })
    expect(response).toMatchObject(rollbackFails ? { outcomeUnknown: true } : { ok: false })
    if (!rollbackFails) {
      expect(response).not.toHaveProperty('outcomeUnknown')
    }
    expect(readAsks(store)).toMatchObject([
      { id: decision.id, status: rollbackFails ? 'interrupted' : 'failed' }
    ])
    expect(
      readWillyAudit().filter(({ command }) => command === 'bots.fork.applyApprovedSoul')
    ).toMatchObject([{ actor: WILLY_BOT_ID, result: rollbackFails ? 'pending' : 'failed' }])
    expect(await readFile(file, 'utf8')).toBe('Before SOUL review\n')
    expect(approvedSoulRevision(assistant.id)).toBe(previous)
    await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  }
)

it.each(['SOUL', 'delegation'] as const)(
  'waits for the terminal %s row to reach disk before reporting success',
  async (kind) => {
    const decision =
      kind === 'SOUL' ? (await proposeSoul()).decision : await proposeDelegationSwitch()
    const writer = vi.mocked(writePluginFileAtomically)
    const write = writer.getMockImplementation()!
    const terminalWrite = Promise.withResolvers<void>()
    const allowTerminalWrite = Promise.withResolvers<void>()
    writer.mockImplementation(async (target, contents, options) => {
      if (target === store.file && contents.includes('"status": "done"')) {
        terminalWrite.resolve()
        await allowTerminalWrite.promise
      }
      await write(target, contents, options)
    })
    const owner = assistantAskIpc()
    const approval = owner('approveAsk', true, decision)
    try {
      await terminalWrite.promise
      const reopened = await loadForkStore('assistant-owner-rpc-fixture')
      expect(reopened.read('assistant.ask', decision.id)).toMatchObject({ status: 'running' })
      expect(readAsks(store)).toMatchObject([{ id: decision.id, status: 'running' }])
      const stillSaving = {}
      expect(await Promise.race([approval, Promise.resolve(stillSaving)])).toBe(stillSaving)
      await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
    } finally {
      allowTerminalWrite.resolve()
      writer.mockImplementation(write)
    }
    await expect(approval).resolves.toEqual({ ok: true })
    const reopened = await loadForkStore('assistant-owner-rpc-fixture')
    expect(reopened.read('assistant.ask', decision.id)).toMatchObject({ status: 'done' })
    await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
  }
)

it.each(['SOUL', 'delegation'] as const)(
  'reports a failed terminal %s save without replaying the confirmed effect',
  async (kind) => {
    const soul = kind === 'SOUL' ? await proposeSoul() : undefined
    const decision = soul?.decision ?? (await proposeDelegationSwitch())
    const owner = assistantAskIpc()
    const writer = vi.mocked(writePluginFileAtomically)
    const write = writer.getMockImplementation()!
    writer.mockImplementation(async (target, contents, options) => {
      if (target === store.file && contents.includes('"status": "done"')) {
        throw new Error('Fixture cannot save the terminal row')
      }
      await write(target, contents, options)
    })
    try {
      await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({
        ok: false,
        outcomeUnknown: true
      })
    } finally {
      writer.mockImplementation(write)
    }
    expect(readAsks(store)).toMatchObject([{ id: decision.id, status: 'interrupted' }])
    const command = soul ? 'bots.fork.applyApprovedSoul' : 'bots.fork.applyDelegationControl'
    expect(readWillyAudit().filter((entry) => entry.command === command)).toMatchObject([
      { actor: WILLY_BOT_ID, result: 'succeeded' }
    ])
    const revision = soul ? approvedSoulRevision(assistant.id) : null
    await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
    const scope = { hostId: 'local', botId: WILLY_BOT_ID }
    await expect(owner('markAskChecked', true, { ...decision, scope })).resolves.toEqual({
      ok: true
    })
    await expect(owner('approveAsk', true, decision)).resolves.toMatchObject({ ok: false })
    if (soul) {
      expect(await readFile(soul.file, 'utf8')).toBe('Reviewed SOUL text\n')
      expect(approvedSoulRevision(assistant.id)).toBe(revision)
    } else {
      expect(willyDelegation()?.enabled()).toBe(false)
      expect(
        readWillyAudit().filter(({ command }) => command === 'delegation.switch')
      ).toHaveLength(1)
    }
  }
)
