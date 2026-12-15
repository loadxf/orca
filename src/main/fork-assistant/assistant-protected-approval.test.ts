import { expect, it, vi } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { isPathInsideOrEqual } from '../../shared/file-access/cross-platform-path'
import { botHomeFolder } from '../bots/bot-home'
import { approvedSoulRevision, establishApprovedBotSouls } from '../bots/bot-approved-soul'
import { loadForkStore } from '../fork-store/fork-store'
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
