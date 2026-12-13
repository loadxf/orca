import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installFakeAppEnvironment } from '../../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import { automationRunsPatchFallbackError } from '../../profile-state/automation-runs/profile-state-automation-runs-patch-codec'
import { deferred, fixture as delayedFixture } from './profile-state-delayed-authority-fixture'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function readRunIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const ids: string[] = []
  for (const item of value) {
    if (typeof item === 'object' && item !== null && 'id' in item && typeof item.id === 'string') {
      ids.push(item.id)
    }
  }
  return ids
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function interceptFirstPatchWithFallback(
  authority: Awaited<ReturnType<typeof delayedFixture>>['authority'],
  options: { failRetry?: boolean } = {}
) {
  const gate = { started: deferred<void>(), finish: deferred<void>() }
  let patchCalls = 0
  let replaceCalls = 0
  const originalPatch = authority.writeAutomationRunsPatch.bind(authority)
  const originalReplace = authority.writeSerializedAutomationRuns.bind(authority)
  const originalComplete = authority.writeCompleteSerializedDomains.bind(authority)

  vi.spyOn(authority, 'writeAutomationRunsPatch').mockImplementation(async (...args) => {
    patchCalls += 1
    if (patchCalls === 1) {
      gate.started.resolve()
      await gate.finish.promise
      throw automationRunsPatchFallbackError('Simulated legacy document fallback')
    }
    return originalPatch(...args)
  })
  vi.spyOn(authority, 'writeCompleteSerializedDomains').mockImplementation(
    async (replacements, patches, automationRunsPatch) => {
      if (automationRunsPatch && patchCalls === 0) {
        patchCalls += 1
        gate.started.resolve()
        await gate.finish.promise
        throw automationRunsPatchFallbackError('Simulated legacy document fallback')
      }
      if (!automationRunsPatch && patchCalls > 0) {
        replaceCalls += 1
        if (options.failRetry) {
          throw automationRunsPatchFallbackError('Unexpected second fallback error')
        }
      }
      return originalComplete(replacements, patches, automationRunsPatch)
    }
  )
  vi.spyOn(authority, 'writeSerializedAutomationRuns').mockImplementation(async (...args) => {
    replaceCalls += 1
    if (options.failRetry) {
      throw automationRunsPatchFallbackError('Unexpected second fallback error')
    }
    return originalReplace(...args)
  })

  return {
    gate,
    counts: () => ({ patchCalls, replaceCalls })
  }
}

describe('writeProfileStateInWorker automationRuns patch fallback', () => {
  it('retries with full replacement during runDurableMutation even when a concurrent edit advances writeGeneration', async () => {
    installFakeAppEnvironment({ getPath: () => makeTempDir('orca-c24-durable-') })
    const { store, authority, readState } = await delayedFixture()
    const [automation] = store.listAutomations()
    expect(automation).toBeDefined()

    const { gate, counts } = interceptFirstPatchWithFallback(authority)

    let rolledBack = false
    let createdId = ''
    const durablePromise = store.runDurableMutation(() => {
      const created = store.createAutomationRun(automation!, 1_700_000_001_000, 'scheduled')
      createdId = created.id
      store.updateSettings({ theme: 'light' })
      return {
        value: 'committed',
        rollback: () => {
          rolledBack = true
        }
      }
    })

    await gate.started.promise
    // Concurrent unrelated edit advances runtime.writeGeneration while the worker patch is in flight.
    store.updateUI({ sidebarWidth: 444 })
    gate.finish.resolve()

    await expect(durablePromise).resolves.toBe('committed')
    expect(rolledBack).toBe(false)
    expect(counts()).toEqual({ patchCalls: 1, replaceCalls: 1 })

    const persisted = readState()
    expect(persisted.settings.theme).toBe('light')
    expect(persisted.ui.sidebarWidth).toBe(444)
    expect(readRunIds(persisted.automationRuns)).toContain(createdId)
  })

  it('commits pending state during flushPendingAsync even when a concurrent edit advances writeGeneration during fallback', async () => {
    installFakeAppEnvironment({ getPath: () => makeTempDir('orca-c24-flush-') })
    const { store, authority, readState } = await delayedFixture()
    const [automation] = store.listAutomations()
    expect(automation).toBeDefined()

    const { gate, counts } = interceptFirstPatchWithFallback(authority)
    const created = store.createAutomationRun(automation!, 1_700_000_002_000, 'scheduled')
    const flushPromise = store.flushPendingAsync()

    await gate.started.promise
    // Concurrent state edit advances runtime.writeGeneration while patch write is in flight.
    store.updateUI({ sidebarWidth: 512 })
    gate.finish.resolve()

    await flushPromise
    expect(counts()).toEqual({ patchCalls: 1, replaceCalls: 1 })

    const persisted = readState()
    expect(persisted.ui.sidebarWidth).toBe(512)
    expect(readRunIds(persisted.automationRuns)).toContain(created.id)
  })

  it('retries at most once when the full-replacement retry also fails', async () => {
    installFakeAppEnvironment({ getPath: () => makeTempDir('orca-c24-retry-once-') })
    const { store, authority, readState } = await delayedFixture()
    const [automation] = store.listAutomations()
    expect(automation).toBeDefined()

    const { gate, counts } = interceptFirstPatchWithFallback(authority, { failRetry: true })
    const first = store.createAutomationRun(automation!, 1_700_000_003_000, 'scheduled')
    const failingFlush = store.flushPendingOrThrowAsync()

    await gate.started.promise
    store.updateUI({ sidebarWidth: 600 })
    gate.finish.resolve()

    await expect(failingFlush).rejects.toThrow('Unexpected second fallback error')
    expect(counts()).toEqual({ patchCalls: 1, replaceCalls: 1 })
    expect(readRunIds(readState().automationRuns)).not.toContain(first.id)
  })
})
