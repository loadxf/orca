import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { IpcMainInvokeEvent } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IpcHandleListener } from './lazy-ipc-handle-group'

function createFakeIpcEvent(): IpcMainInvokeEvent {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: diagnostics IPC handlers ignore the IpcMainInvokeEvent parameter
  return {} as IpcMainInvokeEvent
}

const mocks = vi.hoisted(() => ({
  tempDir: '',
  openPath: vi.fn<(path: string) => Promise<string>>(),
  showMessageBox: vi.fn<() => Promise<{ response: number }>>(),
  collectDiagnosticBundle: vi.fn(),
  uploadDiagnosticBundle: vi.fn(),
  getDiagnosticsStatus: vi.fn(),
  resolveDiagnosticTokenEndpoint: vi.fn()
}))

vi.mock('electron', () => ({
  app: {
    getPath: (name: string) => {
      if (name === 'temp') {
        return mocks.tempDir
      }
      return mocks.tempDir
    },
    getVersion: () => '1.0.0-test'
  },
  dialog: {
    showMessageBox: () => mocks.showMessageBox()
  },
  shell: {
    openPath: (filePath: string) => mocks.openPath(filePath)
  },
  ipcMain: { handle: vi.fn() }
}))

vi.mock('../observability', () => ({
  collectDiagnosticBundle: (args: unknown) => mocks.collectDiagnosticBundle(args),
  deleteDiagnosticBundle: vi.fn(),
  getDiagnosticsStatus: () => mocks.getDiagnosticsStatus(),
  uploadDiagnosticBundle: (args: unknown) => mocks.uploadDiagnosticBundle(args)
}))

vi.mock('../observability/diagnostic-upload-endpoint', () => ({
  resolveDiagnosticOrcaChannel: () => 'stable',
  resolveDiagnosticTokenEndpoint: () => mocks.resolveDiagnosticTokenEndpoint()
}))

import { registerDiagnosticsHandlers } from './diagnostics'

const originalGetuidDescriptor = Object.getOwnPropertyDescriptor(process, 'getuid')

function expectedPreviewDirectory(tempRoot: string): string {
  const uidSuffix = typeof process.getuid === 'function' ? `-${process.getuid()}` : ''
  return join(tempRoot, `orca-diagnostic-bundle-previews${uidSuffix}`)
}

describe('diagnostics bundle preview directory security', () => {
  let root: string
  let handlers: Map<string, IpcHandleListener>
  const invoke = (channel: string, ...args: unknown[]): unknown =>
    handlers.get(channel)!(createFakeIpcEvent(), ...args)

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'orca-diag-preview-'))
    mocks.tempDir = join(root, 'temp')
    mkdirSync(mocks.tempDir, { recursive: true })

    mocks.openPath.mockReset().mockResolvedValue('')
    mocks.showMessageBox.mockReset().mockResolvedValue({ response: 0 })
    mocks.getDiagnosticsStatus.mockReset().mockReturnValue({
      bundleEnabled: true,
      telemetryEnabled: false
    })
    mocks.resolveDiagnosticTokenEndpoint.mockReset().mockReturnValue('https://diag.example/token')
    mocks.uploadDiagnosticBundle
      .mockReset()
      .mockResolvedValue({ ticketId: 'ticket_00000000000001' })
    mocks.collectDiagnosticBundle.mockReset().mockResolvedValue({
      bundleSubmissionId: 'bundle_submission_000001',
      bytes: 2048,
      spanCount: 4,
      payload: '{"span":"redacted"}\n'
    })

    handlers = new Map()
    registerDiagnosticsHandlers({
      handle: (channel, listener) => {
        handlers.set(channel, listener)
      }
    })
  })

  afterEach(() => {
    if (originalGetuidDescriptor) {
      Object.defineProperty(process, 'getuid', originalGetuidDescriptor)
    } else {
      Reflect.deleteProperty(process, 'getuid')
    }
    rmSync(root, { recursive: true, force: true })
  })

  it('refuses to write a diagnostic preview through a squatted symlink preview directory', async () => {
    const attackerDir = join(root, 'attacker')
    mkdirSync(attackerDir, { recursive: true })
    const squattedPreviewDir = expectedPreviewDirectory(mocks.tempDir)
    symlinkSync(attackerDir, squattedPreviewDir, 'junction')

    await expect(invoke('diagnostics:collectBundle', 30)).rejects.toThrow()
    expect(existsSync(join(attackerDir, 'bundle_submission_000001.ndjson'))).toBe(false)
  })

  it('uses a per-UID preview directory and rejects a pre-existing directory with permissive mode or foreign owner', async () => {
    if (typeof process.getuid === 'function') {
      const squattedDir = join(mocks.tempDir, `orca-diagnostic-bundle-previews-${process.getuid()}`)
      mkdirSync(squattedDir, { mode: 0o777 })
      chmodSync(squattedDir, 0o777)

      await expect(invoke('diagnostics:collectBundle', 30)).rejects.toThrow()
      expect(existsSync(join(squattedDir, 'bundle_submission_000001.ndjson'))).toBe(false)
      return
    }

    // On Windows (where process.getuid is undefined), simulate a POSIX UID to verify UID namespacing and ownership/mode checks.
    Object.defineProperty(process, 'getuid', {
      value: () => 4242,
      configurable: true
    })
    const squattedDir = join(mocks.tempDir, 'orca-diagnostic-bundle-previews-4242')
    mkdirSync(squattedDir)

    await expect(invoke('diagnostics:collectBundle', 30)).rejects.toThrow()
    expect(existsSync(join(squattedDir, 'bundle_submission_000001.ndjson'))).toBe(false)
    expect(existsSync(join(mocks.tempDir, 'orca-diagnostic-bundle-previews'))).toBe(false)
  })

  it('preserves preview creation, open-before-upload consent flow, retained payload integrity, and cleanup', async () => {
    const preview = await invoke('diagnostics:collectBundle', 60)
    expect(preview).toEqual({
      bundleSubmissionId: 'bundle_submission_000001',
      bytes: 2048,
      spanCount: 4
    })

    const previewDir = expectedPreviewDirectory(mocks.tempDir)
    const previewFile = join(previewDir, 'bundle_submission_000001.ndjson')
    expect(readFileSync(previewFile, 'utf8')).toBe('{"span":"redacted"}\n')

    // Editing the preview file on disk must not alter the retained payload uploaded to support.
    writeFileSync(previewFile, '{"span":"tampered"}\n', 'utf8')

    await invoke('diagnostics:openBundlePreview', 'bundle_submission_000001')
    expect(mocks.openPath).toHaveBeenCalledWith(previewFile)

    const uploadResult = await invoke('diagnostics:uploadBundle', 'bundle_submission_000001')
    expect(uploadResult).toEqual({ ticketId: 'ticket_00000000000001' })
    expect(mocks.uploadDiagnosticBundle).toHaveBeenCalledWith({
      tokenEndpoint: 'https://diag.example/token',
      payload: '{"span":"redacted"}\n',
      bundleSubmissionId: 'bundle_submission_000001'
    })
    expect(existsSync(previewFile)).toBe(false)
  })

  it('refuses shell.openPath if the preview file was replaced with a symlink before opening', async () => {
    mocks.collectDiagnosticBundle.mockResolvedValueOnce({
      bundleSubmissionId: 'bundle_submission_000002',
      bytes: 1024,
      spanCount: 2,
      payload: '{"span":"ok"}\n'
    })
    await invoke('diagnostics:collectBundle', 15)
    const previewFile = join(
      expectedPreviewDirectory(mocks.tempDir),
      'bundle_submission_000002.ndjson'
    )
    const decoyDir = join(root, 'decoy')
    mkdirSync(decoyDir, { recursive: true })
    unlinkSync(previewFile)
    symlinkSync(decoyDir, previewFile, 'junction')

    await expect(
      invoke('diagnostics:openBundlePreview', 'bundle_submission_000002')
    ).rejects.toThrow('could not open review file')
    expect(mocks.openPath).not.toHaveBeenCalled()
    expect(dirname(previewFile)).toBe(expectedPreviewDirectory(mocks.tempDir))
    await invoke('diagnostics:discardBundlePreview', 'bundle_submission_000002')
  })
})
