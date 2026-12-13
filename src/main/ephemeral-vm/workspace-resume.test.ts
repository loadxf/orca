import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SshConnectionState, SshTarget } from '../../shared/remote-runtime/ssh/ssh-types'
import {
  updateEphemeralVmRuntimeStatus,
  upsertEphemeralVmRuntime
} from '../../shared/remote-runtime/ephemeral-vm-store/ephemeral-vm-runtime-store'
import { findWorkspaceEphemeralVmRuntime } from '../../shared/remote-runtime/ephemeral-vm-store/ephemeral-vm-workspace-runtime'
import type { EphemeralVmRuntimeRecord } from '../../shared/remote-runtime/ephemeral-vm-store/ephemeral-vm-runtimes'
import { getRuntimeOwnedSshTargetId } from '../ssh/targets/ssh-target-runtime-ownership'
import { setSshTargetRegistryHandlers } from '../ssh/targets/ssh-target-registry'
import type { Store } from '../persistence/loading-store/store'

const mocks = vi.hoisted(() => ({
  userDataPath: '',
  sshTargets: new Map<string, SshTarget>(),
  sshStates: new Map<string, SshConnectionState>(),
  connectRegisteredSshTarget: vi.fn(),
  removeRegisteredSshTarget: vi.fn(),
  disconnectRegisteredSshTarget: vi.fn(),
  resumeEphemeralVmRuntime: vi.fn(),
  getRuntimeRecipeContext: vi.fn(),
  resolveEnvironment: vi.fn(),
  reconnectSharedControl: vi.fn(),
  getStatusOwner: vi.fn()
}))

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => mocks.userDataPath)
  }
}))

vi.mock('../ipc/ssh/ssh', () => ({
  getSshConnectionStore: () => ({
    getTarget: (id: string) => mocks.sshTargets.get(id),
    upsertRuntimeOwnedTarget: (
      runtimeId: string,
      target: Omit<SshTarget, 'id' | 'owner' | 'source' | 'lastRequiredPassphrase'>
    ): SshTarget => {
      const id = getRuntimeOwnedSshTargetId(runtimeId)
      const existing = mocks.sshTargets.get(id)
      const next: SshTarget = {
        ...target,
        id,
        configHost: target.configHost ?? target.host,
        owner: { type: 'on-demand-runtime', runtimeId },
        source: 'manual',
        generation: existing?.generation ?? 1
      }
      mocks.sshTargets.set(id, next)
      return next
    }
  })
}))

vi.mock('../ipc/runtime-environments/runtime-environments', () => ({
  invalidateRuntimeEnvironmentTransport: vi.fn()
}))

vi.mock('../ipc/ssh/ssh-session-teardown', () => ({
  disconnectRegisteredSshTarget: mocks.disconnectRegisteredSshTarget,
  removeRegisteredSshTarget: mocks.removeRegisteredSshTarget
}))

vi.mock('./runtime-service', () => ({
  resumeEphemeralVmRuntime: mocks.resumeEphemeralVmRuntime
}))

vi.mock('../ipc/ephemeral-vm/ephemeral-vm-recipe-context', () => ({
  getRuntimeRecipeContext: mocks.getRuntimeRecipeContext
}))

vi.mock('../../shared/remote-runtime/host-store/runtime-environment-store', () => ({
  resolveEnvironment: mocks.resolveEnvironment
}))

vi.mock('../ipc/runtime-environments/connections/runtime-environment-request-connections', () => ({
  getRemoteRuntimeSharedControlDiagnostics: () => undefined,
  getRuntimeEnvironmentStatusOwner: mocks.getStatusOwner,
  reconnectRemoteRuntimeSharedControlConnection: mocks.reconnectSharedControl
}))

vi.mock('../ipc/runtime-environments/status/runtime-environment-contact-loss', () => ({
  clearRuntimeEnvironmentContactLoss: vi.fn(),
  isRuntimeEnvironmentContactLost: () => false
}))

vi.mock('../ipc/runtime-environments/connectivity/runtime-environment-manual-disconnect', () => ({
  isRuntimeEnvironmentManuallyDisconnected: () => false
}))

vi.mock('../ssh/connection/ssh-user-disconnect', () => ({
  isSshUserDisconnected: () => false,
  sshUserDisconnectCount: () => 0
}))

import { connectRuntimeOwnedSshTarget } from './runtime-ssh'
import { resumeEphemeralVmWorkspace } from './workspace-resume'

const tempDirs: string[] = []

function makeUnusedStore(): Store {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: getRuntimeRecipeContext is mocked, so resumeEphemeralVmWorkspace never reads store.
  return {} as Store
}

function makeRuntime(overrides: Partial<EphemeralVmRuntimeRecord> = {}): EphemeralVmRuntimeRecord {
  const id = overrides.id ?? 'rt-1'
  return {
    id,
    recipeId: 'recipe-1',
    recipe: {
      id: 'recipe-1',
      name: 'Dev VM',
      create: './create.sh',
      destroy: './destroy.sh',
      resume: './resume.sh'
    },
    workspaceId: 'ws-1',
    repoId: 'repo-1',
    connectionMode: 'ssh',
    sshTargetId: getRuntimeOwnedSshTargetId(id),
    status: 'running',
    cleanupStatus: 'not_started',
    createdAt: 1_000,
    updatedAt: 1_000,
    recipeResult: {
      schemaVersion: 1,
      connection: {
        type: 'ssh',
        projectRoot: '/workspace/dev',
        target: {
          label: 'Dev VM',
          host: '10.0.0.10',
          port: 22,
          username: 'dev'
        }
      },
      userData: {}
    },
    ...overrides
  }
}

beforeEach(() => {
  mocks.userDataPath = mkdtempSync(join(tmpdir(), 'orca-vm-resume-'))
  tempDirs.push(mocks.userDataPath)
  mocks.sshTargets.clear()
  mocks.sshStates.clear()
  setSshTargetRegistryHandlers({
    connect: mocks.connectRegisteredSshTarget,
    getState: (targetId) => mocks.sshStates.get(targetId)
  })
  mocks.connectRegisteredSshTarget.mockReset()
  mocks.removeRegisteredSshTarget.mockReset().mockImplementation(async (targetId: string) => {
    mocks.sshTargets.delete(targetId)
    mocks.sshStates.delete(targetId)
  })
  mocks.disconnectRegisteredSshTarget.mockReset()
  mocks.resumeEphemeralVmRuntime.mockReset()
  mocks.getRuntimeRecipeContext.mockReset().mockReturnValue({
    repoPath: '/repo',
    recipe: {
      id: 'recipe-1',
      name: 'Dev VM',
      create: './create.sh',
      destroy: './destroy.sh',
      resume: './resume.sh'
    }
  })
  mocks.resolveEnvironment.mockReset().mockResolvedValue({
    id: 'env-1',
    createdAt: 100,
    pairingRevision: 2
  })
  mocks.getStatusOwner
    .mockReset()
    .mockResolvedValue({ refresh: vi.fn().mockResolvedValue(undefined) })
})

afterEach(() => {
  setSshTargetRegistryHandlers({ connect: null, getState: null })
  vi.restoreAllMocks()
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('ephemeral VM SSH wake and lost-contact recovery', () => {
  it('preserves existing SSH target and avoids wedging lost-contact recovery on transient SSH connect failure', async () => {
    const runtime = makeRuntime({ status: 'running' })
    const targetId = runtime.sshTargetId!
    upsertEphemeralVmRuntime(mocks.userDataPath, runtime)
    mocks.sshTargets.set(targetId, {
      id: targetId,
      label: 'Dev VM',
      host: '10.0.0.10',
      configHost: '10.0.0.10',
      port: 22,
      username: 'dev',
      owner: { type: 'on-demand-runtime', runtimeId: runtime.id },
      source: 'manual',
      generation: 7
    })
    mocks.sshStates.set(targetId, {
      targetId,
      status: 'reconnection-failed',
      error: 'lost contact',
      reconnectAttempt: 1
    })

    const resumedRecord = {
      ...runtime,
      status: 'running' as const,
      recipeResult: {
        schemaVersion: 1 as const,
        connection: {
          type: 'ssh' as const,
          projectRoot: '/workspace/dev',
          target: {
            label: 'Dev VM',
            host: '10.0.0.20',
            port: 2222,
            username: 'dev'
          }
        },
        userData: {}
      }
    }
    mocks.resumeEphemeralVmRuntime.mockImplementation(async () => {
      const updated = updateEphemeralVmRuntimeStatus(mocks.userDataPath, runtime.id, {
        status: 'running',
        recipeResult: resumedRecord.recipeResult
      })
      return { ok: true, runtime: updated, skipped: false }
    })

    // First SSH dial fails transiently and clears the old reconnection-failed entry (matching SshConnectionManager.openSession).
    mocks.connectRegisteredSshTarget
      .mockImplementationOnce(async (id: string) => {
        mocks.sshStates.delete(id)
        throw new Error('ECONNREFUSED while sshd boots')
      })
      .mockImplementationOnce(async (id: string) => {
        const connected: SshConnectionState = {
          targetId: id,
          status: 'connected',
          error: null,
          reconnectAttempt: 0,
          managedServer: { kind: 'managed', environmentId: 'env-1' }
        }
        mocks.sshStates.set(id, connected)
        return connected
      })

    const fakeStore = makeUnusedStore()
    await expect(
      resumeEphemeralVmWorkspace(fakeStore, 'ws-1', { sshHeld: false, sshUserDisconnects: 0 })
    ).rejects.toThrow('ECONNREFUSED while sshd boots')

    // Pre-existing target and its generation survive with the resumed address, never wiped.
    expect(mocks.removeRegisteredSshTarget).not.toHaveBeenCalled()
    expect(mocks.sshTargets.get(targetId)).toMatchObject({
      id: targetId,
      host: '10.0.0.20',
      port: 2222,
      generation: 7
    })

    // Runtime is marked resume_failed (not wedged in 'running' with undefined SSH state).
    const afterFirstFailure = findWorkspaceEphemeralVmRuntime(mocks.userDataPath, 'ws-1')
    expect(afterFirstFailure?.status).toBe('resume_failed')

    // Second wake attempt actually retries and reconnects instead of returning early as a no-op.
    const woken = await resumeEphemeralVmWorkspace(fakeStore, 'ws-1', {
      sshHeld: false,
      sshUserDisconnects: 0
    })
    expect(mocks.resumeEphemeralVmRuntime).toHaveBeenCalledTimes(2)
    expect(mocks.connectRegisteredSshTarget).toHaveBeenCalledTimes(2)
    expect(woken?.status).toBe('running')
    expect(woken?.sshTargetId).toBe(targetId)
    expect(woken?.runtimeEnvironmentId).toBe('env-1')
  })

  it('still rolls back a newly created runtime-owned SSH target on initial provisioning failure', async () => {
    mocks.connectRegisteredSshTarget.mockRejectedValueOnce(new Error('auth failed'))

    await expect(
      connectRuntimeOwnedSshTarget({
        runtimeId: 'brand-new-rt',
        connection: {
          type: 'ssh',
          projectRoot: '/workspace',
          target: { label: 'New VM', host: '10.0.0.99', port: 22, username: 'dev' }
        }
      })
    ).rejects.toThrow('auth failed')

    const targetId = getRuntimeOwnedSshTargetId('brand-new-rt')
    expect(mocks.removeRegisteredSshTarget).toHaveBeenCalledWith(targetId)
    expect(mocks.sshTargets.has(targetId)).toBe(false)
  })

  it('restores runtime status on lostContact when resumeEphemeralVmRuntime itself fails', async () => {
    const runtime = makeRuntime({ id: 'rt-lost', workspaceId: 'ws-lost', status: 'running' })
    const targetId = runtime.sshTargetId!
    upsertEphemeralVmRuntime(mocks.userDataPath, runtime)
    mocks.sshStates.set(targetId, {
      targetId,
      status: 'reconnection-failed',
      error: 'lost contact',
      reconnectAttempt: 1
    })
    mocks.resumeEphemeralVmRuntime.mockImplementationOnce(async () => {
      const failed = updateEphemeralVmRuntimeStatus(mocks.userDataPath, runtime.id, {
        status: 'resume_failed'
      })
      return { ok: false, runtime: failed, error: 'provider API unreachable' }
    })

    await expect(
      resumeEphemeralVmWorkspace(makeUnusedStore(), 'ws-lost', {
        sshHeld: false,
        sshUserDisconnects: 0
      })
    ).rejects.toThrow('provider API unreachable')

    expect(findWorkspaceEphemeralVmRuntime(mocks.userDataPath, 'ws-lost')?.status).toBe('running')
    expect(mocks.sshStates.get(targetId)?.status).toBe('reconnection-failed')
    expect(mocks.connectRegisteredSshTarget).not.toHaveBeenCalled()
  })

  it('refreshes target without dialing when sshHeld is true on suspended VM wake', async () => {
    const runtime = makeRuntime({ id: 'rt-held', workspaceId: 'ws-held', status: 'suspended' })
    const targetId = runtime.sshTargetId!
    upsertEphemeralVmRuntime(mocks.userDataPath, runtime)
    mocks.resumeEphemeralVmRuntime.mockImplementationOnce(async () => {
      const updated = updateEphemeralVmRuntimeStatus(mocks.userDataPath, runtime.id, {
        status: 'running'
      })
      return { ok: true, runtime: updated, skipped: false }
    })

    const result = await resumeEphemeralVmWorkspace(makeUnusedStore(), 'ws-held', {
      sshHeld: true,
      sshUserDisconnects: 0
    })

    expect(mocks.connectRegisteredSshTarget).not.toHaveBeenCalled()
    expect(mocks.sshTargets.get(targetId)).toMatchObject({ id: targetId, host: '10.0.0.10' })
    expect(result?.status).toBe('running')
  })
})
