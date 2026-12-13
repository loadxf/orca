import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DESKTOP_BROWSER_BRIDGE_DOWNLOAD_ABORT_METHOD,
  DESKTOP_BROWSER_BRIDGE_DOWNLOAD_WRITE_METHOD,
  DESKTOP_BROWSER_BRIDGE_FILE_READ_METHOD
} from '../../../shared/browser/client-hosting/desktop-browser-bridge-file-transfer-protocol'
import { takeClaimedBrowserDownloadRoute } from '../client-hosts/file-transfers/browser-client-download-routing'
import {
  BrowserClientDownloadRelay,
  sendStagedDownload
} from '../client-hosts/file-transfers/browser-client-download-relay'
import { BrowserClientFileChannelTransport } from '../client-hosts/file-transfers/browser-client-file-channel-transport'
import { BrowserClientUploadStaging } from '../client-hosts/file-transfers/browser-client-upload-staging'
import type { DesktopBrowserBridgeHostChannel } from './desktop-browser-bridge-connection'
import { DesktopBrowserBridgeHostFiles } from './desktop-browser-bridge-host-files'

function createHostChannel(
  onRequest: (method: string, params: Record<string, unknown>) => Promise<unknown>
): DesktopBrowserBridgeHostChannel {
  return {
    attachmentId: 'attach-1',
    requestId: 'req-1',
    request: onRequest
  }
}

describe('DesktopBrowserBridgeHostFiles staging root ownership', () => {
  let root: string
  let victim: string

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'orca-bridge-host-files-'))
    victim = path.join(root, 'victim')
    mkdirSync(path.join(victim, 'uploads'), { recursive: true })
    mkdirSync(path.join(victim, 'downloads'), { recursive: true })
    writeFileSync(path.join(victim, 'uploads', 'keep.txt'), 'KEEP_UPLOAD')
    writeFileSync(path.join(victim, 'downloads', 'keep.txt'), 'KEEP_DOWNLOAD')
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('refuses sweep, upload, and download when stagingRoot is a squatted symlink/junction', async () => {
    const squattedRoot = path.join(root, 'squatted-staging-root')
    symlinkSync(victim, squattedRoot, 'junction')

    const hostFiles = new DesktopBrowserBridgeHostFiles({
      stagingRoot: squattedRoot,
      hostLabel: () => 'ssh-host'
    })
    const hostRequests: { method: string; params: Record<string, unknown> }[] = []
    const host = createHostChannel(async (method, params) => {
      hostRequests.push({ method, params })
      if (method === DESKTOP_BROWSER_BRIDGE_FILE_READ_METHOD) {
        return {
          contentBase64: Buffer.from('hello').toString('base64'),
          bytesRead: 5,
          totalBytes: 5,
          eof: true
        }
      }
      return { accepted: true, path: 'downloads/file.txt' }
    })
    const dispatch = vi.fn(async () => ({
      id: '1',
      ok: true as const,
      result: {},
      _meta: { runtimeId: 'rt-1' }
    }))

    await expect(
      hostFiles.upload({ files: ['note.txt'] }, 'ws-1', host, dispatch)
    ).rejects.toThrow()
    await expect(
      hostFiles.download({ transferId: 'tx-1', page: 'page-1' }, host, dispatch)
    ).rejects.toThrow()

    expect(dispatch).not.toHaveBeenCalled()
    expect(readFileSync(path.join(victim, 'uploads', 'keep.txt'), 'utf8')).toBe('KEEP_UPLOAD')
    expect(readFileSync(path.join(victim, 'downloads', 'keep.txt'), 'utf8')).toBe('KEEP_DOWNLOAD')
  })

  it('refuses to exfiltrate bytes when a download transfer directory is replaced by a symlink/junction', async () => {
    const stagingRoot = path.join(root, 'legit-staging')
    const secretDir = path.join(root, 'secret-dir')
    mkdirSync(secretDir, { recursive: true })
    writeFileSync(path.join(secretDir, 'download'), 'TOP_SECRET_DESKTOP_FILE')

    const hostFiles = new DesktopBrowserBridgeHostFiles({
      stagingRoot,
      hostLabel: () => 'ssh-host'
    })
    const writeCalls: Record<string, unknown>[] = []
    const abortCalls: Record<string, unknown>[] = []
    const host = createHostChannel(async (method, params) => {
      if (method === DESKTOP_BROWSER_BRIDGE_DOWNLOAD_WRITE_METHOD) {
        writeCalls.push(params)
        return { accepted: true, path: 'downloads/leaked.txt' }
      }
      if (method === DESKTOP_BROWSER_BRIDGE_DOWNLOAD_ABORT_METHOD) {
        abortCalls.push(params)
      }
      return { ok: true }
    })

    let stagedPath = ''
    await hostFiles.download({ transferId: 'tx-swap', page: 'page-1' }, host, async (params) => {
      stagedPath = typeof params.path === 'string' ? params.path : ''
      const route = takeClaimedBrowserDownloadRoute(stagedPath)
      expect(route).not.toBeNull()
      const transferDir = path.dirname(stagedPath)
      mkdirSync(path.dirname(transferDir), { recursive: true })
      rmSync(transferDir, { recursive: true, force: true })
      symlinkSync(secretDir, transferDir, 'junction')
      await expect(route!.complete('leaked.txt')).rejects.toThrow()
      return { id: '1', ok: true as const, result: {}, _meta: { runtimeId: 'rt-1' } }
    })

    expect(writeCalls).toEqual([])
    expect(abortCalls).toHaveLength(1)
    expect(readFileSync(path.join(secretDir, 'download'), 'utf8')).toBe('TOP_SECRET_DESKTOP_FILE')
  })

  it('sweeps owned leftovers and completes normal uploads and downloads under a safe staging root', async () => {
    const stagingRoot = path.join(root, 'owned-staging')
    mkdirSync(path.join(stagingRoot, 'uploads', 'stale-upload'), { recursive: true, mode: 0o700 })
    mkdirSync(path.join(stagingRoot, 'downloads', 'stale-download'), {
      recursive: true,
      mode: 0o700
    })
    writeFileSync(path.join(stagingRoot, 'uploads', 'stale-upload', 'old.txt'), 'old')
    writeFileSync(path.join(stagingRoot, 'downloads', 'stale-download', 'old.txt'), 'old')

    const hostFiles = new DesktopBrowserBridgeHostFiles({
      stagingRoot,
      hostLabel: () => 'ssh-host'
    })
    const downloadedChunks: string[] = []
    const host = createHostChannel(async (method, params) => {
      if (method === DESKTOP_BROWSER_BRIDGE_FILE_READ_METHOD) {
        return {
          contentBase64: Buffer.from('upload-payload').toString('base64'),
          bytesRead: 14,
          totalBytes: 14,
          eof: true
        }
      }
      if (method === DESKTOP_BROWSER_BRIDGE_DOWNLOAD_WRITE_METHOD) {
        if (typeof params.contentBase64 === 'string' && params.contentBase64.length > 0) {
          downloadedChunks.push(Buffer.from(params.contentBase64, 'base64').toString('utf8'))
        }
        return { accepted: true, path: 'downloads/report.txt' }
      }
      return { ok: true }
    })

    let stagedUploadPath = ''
    const uploadResponse = await hostFiles.upload(
      { files: ['report.txt'] },
      'ws-1',
      host,
      async (params) => {
        const files = Array.isArray(params.files) ? params.files : []
        stagedUploadPath = typeof files[0] === 'string' ? files[0] : ''
        expect(readFileSync(stagedUploadPath, 'utf8')).toBe('upload-payload')
        return {
          id: '1',
          ok: true as const,
          result: { uploaded: true },
          _meta: { runtimeId: 'rt-1' }
        }
      }
    )
    expect(uploadResponse).toEqual({
      id: '1',
      ok: true,
      result: { uploaded: true },
      _meta: { runtimeId: 'rt-1' }
    })
    expect(existsSync(path.join(stagingRoot, 'uploads', 'stale-upload'))).toBe(false)

    let completionResult: unknown
    const downloadResponse = await hostFiles.download(
      { transferId: 'tx-ok', page: 'page-1' },
      host,
      async (params) => {
        const savePath = typeof params.path === 'string' ? params.path : ''
        const route = takeClaimedBrowserDownloadRoute(savePath)
        expect(route).not.toBeNull()
        mkdirSync(path.dirname(savePath), { recursive: true })
        writeFileSync(savePath, 'download-payload')
        completionResult = await route!.complete('report.txt')
        return {
          id: '1',
          ok: true as const,
          result: { saved: true },
          _meta: { runtimeId: 'rt-1' }
        }
      }
    )
    expect(downloadResponse).toEqual({
      id: '1',
      ok: true,
      result: { saved: true },
      _meta: { runtimeId: 'rt-1' }
    })
    expect(existsSync(path.join(stagingRoot, 'downloads', 'stale-download'))).toBe(false)
    expect(downloadedChunks.join('')).toBe('download-payload')
    expect(completionResult).toEqual({
      workspaceRelativePath: 'downloads/report.txt',
      hostLabel: 'ssh-host'
    })
  })

  it('refuses squatted roots in BrowserClientUploadStaging and BrowserClientDownloadRelay without sweeping victim contents', async () => {
    const squattedRoot = path.join(root, 'squatted-file-channel')
    symlinkSync(victim, squattedRoot, 'junction')

    const uploadStaging = new BrowserClientUploadStaging(path.join(squattedRoot, 'uploads'), {
      ownedAncestorRoot: squattedRoot
    })
    await expect(
      uploadStaging.stage({
        browserPageId: 'page-1',
        pageHostGeneration: 1,
        files: [{ remotePath: 'a.txt', contents: Buffer.from('abc') }]
      })
    ).rejects.toThrow('browser_client_upload_staging_unsafe')

    const transport = new BrowserClientFileChannelTransport()
    transport.bind({
      fileChannelNegotiated: true,
      fileChannelAvailability: 'negotiated',
      sendFileChannelRequest: async () => ({
        id: '1',
        ok: true as const,
        result: { accepted: true, workspaceRelativePath: 'downloads/file.txt' },
        _meta: { runtimeId: 'rt-1' }
      })
    })
    const relay = new BrowserClientDownloadRelay({
      stagingRoot: path.join(squattedRoot, 'downloads'),
      ownedAncestorRoot: squattedRoot,
      hostLabel: 'paired-host',
      transport,
      resolvePage: () => ({
        authorityRuntimeId: 'rt-1',
        authorityEpoch: 'ep-1',
        browserHostClientId: 'client-1',
        browserHostGeneration: 1,
        browserPageId: 'page-1',
        pageHostGeneration: 1,
        browserProfileId: 'profile-1',
        executionHostKey: 'runtime:env-1',
        state: 'active' as const
      })
    })
    await expect(relay.ready).resolves.toBe(false)
    expect(relay.route({ guestWebContentsId: 42, filename: 'report.txt' })).toEqual({
      kind: 'unavailable'
    })

    expect(readFileSync(path.join(victim, 'uploads', 'keep.txt'), 'utf8')).toBe('KEEP_UPLOAD')
    expect(readFileSync(path.join(victim, 'downloads', 'keep.txt'), 'utf8')).toBe('KEEP_DOWNLOAD')
  })

  it('refuses non-regular or symlinked staging files in sendStagedDownload', async () => {
    const junctionPath = path.join(root, 'download-as-junction')
    symlinkSync(victim, junctionPath, 'junction')
    const write = vi.fn(async () => 'downloads/out.txt')

    await expect(sendStagedDownload(junctionPath, () => undefined, write)).rejects.toThrow(
      'browser_client_download_unsafe_staging_file'
    )
    expect(write).not.toHaveBeenCalled()
  })

  it.skipIf(process.platform === 'win32')(
    'refuses a file symlink at stagingPath in sendStagedDownload on POSIX',
    async () => {
      const secretFile = path.join(root, 'secret.txt')
      const symlinkFile = path.join(root, 'download-link')
      writeFileSync(secretFile, 'SECRET_BYTES')
      symlinkSync(secretFile, symlinkFile)
      const write = vi.fn(async () => 'downloads/out.txt')

      await expect(sendStagedDownload(symlinkFile, () => undefined, write)).rejects.toThrow(
        'browser_client_download_unsafe_staging_file'
      )
      expect(write).not.toHaveBeenCalled()
    }
  )
})
