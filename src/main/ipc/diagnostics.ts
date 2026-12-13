// Main owns redacted payloads and upload endpoints; validate renderer requests and enforce consent here (telemetry-error-tracking.md).

import { app, dialog, ipcMain, shell } from 'electron'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import { constants as fsConstants } from 'node:fs'
import { lstat, mkdir, open, unlink } from 'node:fs/promises'
import { arch as osArch, platform as osPlatform, release as osRelease, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { getOwnedTempStagingRoot } from '../filesystem/owned-temp-staging-root'
import { isSafeOwnedDirectory } from '../../shared/secure-storage/owned-private-directory'
import {
  collectDiagnosticBundle,
  deleteDiagnosticBundle,
  getDiagnosticsStatus,
  uploadDiagnosticBundle,
  type DiagnosticsStatus
} from '../observability'
import { translateMain } from '../i18n/main-i18n'
import { diagnosticsBundleFailure } from '../../shared/diagnostics/bundles/diagnostics-bundle-failure-copy'
import type { CollectedBundle } from '../observability/bundle'
import type { UploadBundleResult } from '../observability/diagnostic-bundle-upload'
import {
  resolveDiagnosticOrcaChannel,
  resolveDiagnosticTokenEndpoint
} from '../observability/diagnostic-upload-endpoint'

export type DiagnosticsBundlePreview = Omit<CollectedBundle, 'payload'>
type UploadBundleIpcResult = UploadBundleResult | { canceled: true }

const PENDING_BUNDLE_TTL_MS = 15 * 60 * 1000
const MAX_PENDING_BUNDLES = 8

type PendingBundle = {
  bundle: CollectedBundle
  readonly createdAtMs: number
  readonly previewFilePath: string
  ttlTimer: ReturnType<typeof setTimeout>
  previewOpened: boolean
}

const pendingBundles = new Map<string, PendingBundle>()

function prunePendingBundles(now = Date.now()): Promise<void> {
  const deletions: Promise<void>[] = []
  for (const [id, pending] of pendingBundles) {
    if (now - pending.createdAtMs > PENDING_BUNDLE_TTL_MS) {
      deletions.push(deletePendingBundle(id))
    }
  }
  while (pendingBundles.size > MAX_PENDING_BUNDLES) {
    const oldest = pendingBundles.keys().next().value
    if (!oldest) {
      break
    }
    deletions.push(deletePendingBundle(oldest))
  }
  return Promise.all(deletions).then(() => undefined)
}

async function rememberBundle(bundle: CollectedBundle): Promise<void> {
  await deletePendingBundle(bundle.bundleSubmissionId)
  const previewFilePath = await writeBundlePreviewFile(bundle)
  pendingBundles.set(bundle.bundleSubmissionId, {
    bundle,
    createdAtMs: Date.now(),
    previewFilePath,
    // Expire retained payloads even if no further renderer call arrives.
    ttlTimer: schedulePendingBundleExpiry(bundle.bundleSubmissionId),
    previewOpened: false
  })
  await prunePendingBundles()
}

function schedulePendingBundleExpiry(bundleSubmissionId: string): ReturnType<typeof setTimeout> {
  const timer = setTimeout(() => {
    void deletePendingBundle(bundleSubmissionId)
  }, PENDING_BUNDLE_TTL_MS)
  if (typeof timer === 'object' && 'unref' in timer) {
    timer.unref()
  }
  return timer
}

function toBundlePreview(bundle: CollectedBundle): DiagnosticsBundlePreview {
  return {
    bundleSubmissionId: bundle.bundleSubmissionId,
    bytes: bundle.bytes,
    spanCount: bundle.spanCount
  }
}

const DIAGNOSTIC_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/

function isDiagnosticId(value: unknown): value is string {
  return typeof value === 'string' && DIAGNOSTIC_ID_PATTERN.test(value)
}

function assertBundleSubmissionId(bundleSubmissionId: unknown): string {
  if (!isDiagnosticId(bundleSubmissionId)) {
    throw new Error('bundleSubmissionId has invalid format')
  }
  return bundleSubmissionId
}

function getPendingBundleForUpload(bundleSubmissionId: unknown): {
  readonly bundle: CollectedBundle
  readonly payload: string
} {
  const id = assertBundleSubmissionId(bundleSubmissionId)
  void prunePendingBundles()
  const pending = pendingBundles.get(id)
  if (!pending) {
    throw diagnosticsBundleFailure('expiredBeforeSending')
  }
  if (!pending.previewOpened) {
    throw diagnosticsBundleFailure('previewNotOpened')
  }
  // Preview files are editable; upload only main's retained redacted bytes.
  return { bundle: pending.bundle, payload: pending.bundle.payload }
}

function getPendingPreviewFilePath(bundleSubmissionId: unknown): {
  readonly id: string
  readonly previewFilePath: string
} {
  const id = assertBundleSubmissionId(bundleSubmissionId)
  void prunePendingBundles()
  const pending = pendingBundles.get(id)
  if (!pending) {
    throw diagnosticsBundleFailure('expiredBeforeOpening')
  }
  return { id, previewFilePath: pending.previewFilePath }
}

function discardPendingBundle(bundleSubmissionId: unknown): Promise<void> {
  return deletePendingBundle(assertBundleSubmissionId(bundleSubmissionId))
}

function deletePendingBundle(bundleSubmissionId: string): Promise<void> {
  const pending = pendingBundles.get(bundleSubmissionId)
  if (!pending) {
    return Promise.resolve()
  }
  clearTimeout(pending.ttlTimer)
  pendingBundles.delete(bundleSubmissionId)
  return deletePreviewFile(pending.previewFilePath)
}

async function isSafeOwnedPreviewFile(filePath: string): Promise<boolean> {
  try {
    const [stats, dirStats] = await Promise.all([lstat(filePath), lstat(dirname(filePath))])
    return (
      isSafeOwnedDirectory(dirStats) &&
      stats.isFile() &&
      !stats.isSymbolicLink() &&
      (typeof process.getuid !== 'function' || stats.uid === process.getuid())
    )
  } catch {
    return false
  }
}

function getPreviewDirectory(): string {
  let base: string
  try {
    base = app.getPath('temp')
  } catch {
    base = tmpdir()
  }
  return getOwnedTempStagingRoot(base, 'orca-diagnostic-bundle-previews')
}

async function writeBundlePreviewFile(bundle: CollectedBundle): Promise<string> {
  const previewDirectory = getPreviewDirectory()
  await mkdir(previewDirectory, { mode: 0o700, recursive: true })
  if (!isSafeOwnedDirectory(await lstat(previewDirectory))) {
    throw new Error('Diagnostic preview directory is not owned by the current user')
  }
  const previewFilePath = join(previewDirectory, `${bundle.bundleSubmissionId}.ndjson`)
  const flags =
    fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | (fsConstants.O_NOFOLLOW || 0)
  const handle = await open(previewFilePath, flags, 0o600)
  let wrote = false
  try {
    await handle.writeFile(bundle.payload, { encoding: 'utf8' })
    wrote = true
  } finally {
    try {
      await handle.close()
    } finally {
      if (!wrote) {
        await deletePreviewFile(previewFilePath)
      }
    }
  }
  return previewFilePath
}

async function deletePreviewFile(filePath: string): Promise<void> {
  try {
    if (isSafeOwnedDirectory(await lstat(dirname(filePath)))) {
      await unlink(filePath)
    }
  } catch {
    /* best effort */
  }
}

async function confirmBundleUpload(bundle: CollectedBundle): Promise<boolean> {
  const result = await dialog.showMessageBox({
    type: 'question',
    buttons: [
      translateMain('auto.main.ipc.diagnostics.uploadConfirm.send', 'Send'),
      translateMain('auto.main.ipc.diagnostics.uploadConfirm.cancel', 'Cancel')
    ],
    defaultId: 1,
    cancelId: 1,
    title: translateMain(
      'auto.main.ipc.diagnostics.uploadConfirm.title',
      'Send this file to support?'
    ),
    message: translateMain(
      'auto.main.ipc.diagnostics.uploadConfirm.message',
      'This uploads the redacted app diagnostics file you reviewed.'
    ),
    detail: translateMain(
      'auto.main.ipc.diagnostics.uploadConfirm.detail',
      'Diagnostic ID: {{id}}\nDiagnostic records: {{records}}\nSize: {{sizeKb}} KB',
      {
        id: bundle.bundleSubmissionId,
        records: bundle.spanCount,
        sizeKb: Math.round(bundle.bytes / 1024)
      }
    )
  })
  return result.response === 0
}

export function registerDiagnosticsHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('diagnostics:getStatus', (): DiagnosticsStatus => getDiagnosticsStatus())

  ipc.handle(
    'diagnostics:collectBundle',
    async (_event, lookbackMinutesIn: unknown): Promise<DiagnosticsBundlePreview> => {
      // Enforce consent in main; hiding renderer controls is insufficient.
      const status = getDiagnosticsStatus()
      if (!status.bundleEnabled) {
        throw diagnosticsBundleFailure('creatingDisabled')
      }
      // Validate untyped IPC input before applying the default lookback.
      const lookbackMinutes =
        typeof lookbackMinutesIn === 'number' && Number.isFinite(lookbackMinutesIn)
          ? Math.max(1, Math.min(30 * 24 * 60, Math.floor(lookbackMinutesIn)))
          : undefined
      const bundle = await collectDiagnosticBundle({
        appVersion: app.getVersion(),
        platform: osPlatform(),
        arch: osArch(),
        osRelease: osRelease(),
        orcaChannel: resolveDiagnosticOrcaChannel(),
        ...(lookbackMinutes !== undefined ? { lookbackMinutes } : {})
      })
      await rememberBundle(bundle)
      return toBundlePreview(bundle)
    }
  )

  ipc.handle(
    'diagnostics:uploadBundle',
    async (_event, bundleSubmissionId: unknown): Promise<UploadBundleIpcResult> => {
      // Accept only main-retained payload IDs, never renderer-supplied bytes.
      const pendingForConfirmation = getPendingBundleForUpload(bundleSubmissionId)
      // Recheck consent in case it changed after collection.
      if (!getDiagnosticsStatus().bundleEnabled) {
        throw diagnosticsBundleFailure('sendingDisabled')
      }
      const confirmed = await confirmBundleUpload(pendingForConfirmation.bundle)
      if (!confirmed) {
        return { canceled: true }
      }
      // Revalidate after the dialog: payloads can be discarded or consent revoked while it is open.
      const { bundle, payload } = getPendingBundleForUpload(bundleSubmissionId)
      if (!getDiagnosticsStatus().bundleEnabled) {
        throw diagnosticsBundleFailure('sendingDisabled')
      }
      const tokenEndpoint = resolveDiagnosticTokenEndpoint()
      if (!tokenEndpoint) {
        throw diagnosticsBundleFailure('sendingNotConfigured')
      }
      const result = await uploadDiagnosticBundle({
        tokenEndpoint,
        payload,
        bundleSubmissionId: bundle.bundleSubmissionId
      })
      const uploadedPending = pendingBundles.get(bundle.bundleSubmissionId)
      if (uploadedPending) {
        await deletePendingBundle(bundle.bundleSubmissionId)
      }
      return result
    }
  )

  ipc.handle('diagnostics:openBundlePreview', async (_event, bundleSubmissionId: unknown) => {
    const { id, previewFilePath } = getPendingPreviewFilePath(bundleSubmissionId)
    if (!(await isSafeOwnedPreviewFile(previewFilePath))) {
      throw diagnosticsBundleFailure('previewOpenFailed')
    }
    const errorMessage = await shell.openPath(previewFilePath)
    if (errorMessage) {
      throw diagnosticsBundleFailure('previewOpenFailed')
    }
    const pending = pendingBundles.get(id)
    if (pending) {
      pending.previewOpened = true
    }
  })

  ipc.handle('diagnostics:discardBundlePreview', (_event, bundleSubmissionId: unknown) =>
    discardPendingBundle(bundleSubmissionId)
  )

  ipc.handle('diagnostics:deleteBundle', async (_event, ticketId: unknown): Promise<void> => {
    if (!isDiagnosticId(ticketId)) {
      throw new Error('ticketId has invalid format')
    }
    const tokenEndpoint = resolveDiagnosticTokenEndpoint()
    if (!tokenEndpoint) {
      throw diagnosticsBundleFailure('deleteNotConfigured')
    }
    await deleteDiagnosticBundle({ tokenEndpoint, ticketId })
  })
}
