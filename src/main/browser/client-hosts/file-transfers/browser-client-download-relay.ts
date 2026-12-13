import { randomUUID } from 'node:crypto'
import { constants, mkdirSync } from 'node:fs'
import { lstat, open, rm } from 'node:fs/promises'
import path from 'node:path'

import {
  BROWSER_CLIENT_FILE_CHANNEL_CHUNK_MAX_BYTES,
  BROWSER_CLIENT_FILE_CHANNEL_PROTOCOL_VERSION,
  BROWSER_CLIENT_FILE_CHANNEL_TRANSFER_MAX_BYTES,
  BrowserClientFileChannelWriteResult
} from '../../../../shared/browser/client-hosting/browser-client-file-channel-protocol'
import type { BrowserClientHostedPageInventory } from '../../../../shared/browser/client-hosting/browser-client-host-protocol'
import type { BrowserDownloadFinishedEvent } from '../../../../shared/browser/guest-lifecycle/browser-guest-events'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import {
  ensureOwnedDirectoryChain,
  resolveOwnedStagingChain,
  verifyOwnedDirectoryChain
} from '../../../filesystem/owned-temp-staging-root'
import type { BrowserClientFileChannelTransport } from './browser-client-file-channel-transport'
import type {
  BrowserClientDownloadRouteInput,
  BrowserClientDownloadRouteOutcome
} from './browser-client-download-routing'

export const BROWSER_CLIENT_FILE_CHANNEL_WRITE_METHOD = 'browser.clientHost.fileChannel.write'
export const BROWSER_CLIENT_FILE_CHANNEL_ABORT_METHOD = 'browser.clientHost.fileChannel.abort'
export const BROWSER_CLIENT_FILE_CHANNEL_BEGIN_METHOD = 'browser.clientHost.fileChannel.begin'

type RelayFilesystem = {
  // will-download must setSavePath synchronously, so create the transfer directory before returning.
  mkdirSync(directory: string): void
  ensureDirectoryChain(root: string, segments: readonly string[]): Promise<boolean>
  verifyDirectoryChain(root: string, segments: readonly string[]): Promise<boolean>
  readChunks(filePath: string, chunkBytes: number): AsyncIterable<Buffer>
  size(filePath: string): Promise<number>
  removeDirectory(directory: string): Promise<void>
}

async function statSafeRegularDownloadFile(filePath: string): Promise<number> {
  const fileStats = await lstat(filePath)
  if (fileStats.isSymbolicLink() || !fileStats.isFile()) {
    throw new Error('browser_client_download_unsafe_staging_file')
  }
  return fileStats.size
}

const nodeRelayFilesystem: RelayFilesystem = {
  mkdirSync: (directory) => {
    mkdirSync(directory, { mode: 0o700 })
  },
  ensureDirectoryChain: ensureOwnedDirectoryChain,
  verifyDirectoryChain: verifyOwnedDirectoryChain,
  readChunks: async function* (filePath, chunkBytes) {
    await statSafeRegularDownloadFile(filePath)
    const handle = await open(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
    try {
      if (!(await handle.stat()).isFile()) {
        throw new Error('browser_client_download_unsafe_staging_file')
      }
      const buffer = Buffer.alloc(chunkBytes)
      for (;;) {
        const { bytesRead } = await handle.read(buffer, 0, chunkBytes, null)
        if (bytesRead === 0) {
          return
        }
        yield Buffer.from(buffer.subarray(0, bytesRead))
      }
    } finally {
      await handle.close()
    }
  },
  size: statSafeRegularDownloadFile,
  removeDirectory: async (directory) => {
    await rm(directory, { recursive: true, force: true })
  }
}

/** Streams a finished staged download to its host; resolves where the host saved it. */
export async function sendStagedDownload(
  stagingPath: string,
  // Cancellation can arrive between chunks; it is checked before every write.
  assertNotCanceled: () => void,
  write: (chunk: {
    contentBase64: string
    offset: number
    final: boolean
  }) => Promise<string | null>,
  filesystem: Pick<RelayFilesystem, 'readChunks' | 'size'> = nodeRelayFilesystem
): Promise<string> {
  assertNotCanceled()
  if ((await filesystem.size(stagingPath)) > BROWSER_CLIENT_FILE_CHANNEL_TRANSFER_MAX_BYTES) {
    throw new Error('browser_client_download_too_large')
  }
  let offset = 0
  for await (const chunk of filesystem.readChunks(
    stagingPath,
    BROWSER_CLIENT_FILE_CHANNEL_CHUNK_MAX_BYTES
  )) {
    assertNotCanceled()
    if (offset + chunk.byteLength > BROWSER_CLIENT_FILE_CHANNEL_TRANSFER_MAX_BYTES) {
      throw new Error('browser_client_download_too_large')
    }
    await write({ contentBase64: chunk.toString('base64'), offset, final: false })
    offset += chunk.byteLength
  }
  assertNotCanceled()
  // Send a final chunk even for empty files so the remote commits them.
  const destination = await write({ contentBase64: '', offset, final: true })
  if (!destination) {
    throw new Error('browser_client_download_destination_missing')
  }
  return destination
}

export class BrowserClientDownloadRelay {
  private readonly filesystem: RelayFilesystem
  private readonly ownedChain: { root: string; segments: readonly string[] }
  private rootReady = false
  readonly ready: Promise<boolean>

  constructor(
    private readonly options: {
      stagingRoot: string
      ownedAncestorRoot?: string
      /** Non-page-controlled label for the execution host, shown beside the remote destination. */
      hostLabel: string
      transport: BrowserClientFileChannelTransport
      resolvePage(guestWebContentsId: number): BrowserClientHostedPageInventory | undefined
      filesystem?: RelayFilesystem
    }
  ) {
    this.filesystem = options.filesystem ?? nodeRelayFilesystem
    this.ownedChain = resolveOwnedStagingChain(options.stagingRoot, options.ownedAncestorRoot)
    this.ready = this.prepareStagingRoot()
  }

  private async prepareStagingRoot(): Promise<boolean> {
    const { root, segments } = this.ownedChain
    try {
      if (await this.filesystem.verifyDirectoryChain(root, segments)) {
        await this.filesystem.removeDirectory(this.options.stagingRoot).catch(() => undefined)
      }
      this.rootReady = await this.filesystem.ensureDirectoryChain(root, segments)
      return this.rootReady
    } catch {
      this.rootReady = false
      return false
    }
  }

  private verifyTransferDirectory(transferId: string): Promise<boolean> {
    return this.filesystem.verifyDirectoryChain(this.ownedChain.root, [
      ...this.ownedChain.segments,
      transferId
    ])
  }

  private async removeOwnedTransferDirectory(transfer: StagedTransfer): Promise<void> {
    if (await this.verifyTransferDirectory(transfer.transferId)) {
      await this.filesystem.removeDirectory(transfer.directory)
    }
  }

  route(input: BrowserClientDownloadRouteInput): BrowserClientDownloadRouteOutcome {
    const page = this.options.resolvePage(input.guestWebContentsId)
    if (!page) {
      return { kind: 'unowned' }
    }
    const availability = this.options.transport.availability
    if (availability !== 'negotiated') {
      return availability === 'unsupported' ? { kind: 'local-fallback' } : { kind: 'unavailable' }
    }
    if (!this.rootReady) {
      return { kind: 'unavailable' }
    }
    const transferId = randomUUID()
    const transfer: StagedTransfer = {
      transferId,
      directory: path.join(this.options.stagingRoot, transferId),
      stagingPath: path.join(this.options.stagingRoot, transferId, 'download'),
      canceled: false,
      aborting: null,
      begun: Promise.resolve(null)
    }
    try {
      this.filesystem.mkdirSync(transfer.directory)
    } catch {
      return { kind: 'unavailable' }
    }
    // Tells the page's host what started this download before any byte arrives.
    transfer.begun = this.options.transport
      .request(BROWSER_CLIENT_FILE_CHANNEL_BEGIN_METHOD, {
        ...fileChannelAuthority(page),
        transferId,
        filename: (input.filename || 'download').slice(0, 255),
        documentUrl: (input.documentUrl ?? '').slice(0, 8192),
        ...(input.agentDownload ? { agentDownload: true } : {})
      })
      .then(
        () => null,
        (error: unknown) => (hasRuntimeRpcErrorCode(error, 'method_not_found') ? null : error)
      )
    return {
      kind: 'remote',
      route: {
        transferId,
        browserPageId: page.browserPageId,
        stagingPath: transfer.stagingPath,
        complete: (filename) => this.complete(page, transfer, filename),
        abort: () => this.abort(page, transfer)
      }
    }
  }

  private async complete(
    page: BrowserClientHostedPageInventory,
    transfer: StagedTransfer,
    filename: string
  ): Promise<NonNullable<BrowserDownloadFinishedEvent['remoteDestination']>> {
    const { transferId, stagingPath } = transfer
    try {
      if ((await transfer.begun) !== null) {
        throw new Error('browser_client_download_begin_failed')
      }
      if (!(await this.verifyTransferDirectory(transferId))) {
        throw new Error('browser_client_download_unsafe_staging_dir')
      }
      const authority = fileChannelAuthority(page)
      const workspaceRelativePath = await sendStagedDownload(
        stagingPath,
        () => assertNotCanceled(transfer),
        (chunk) => this.write(authority, { transferId, filename, ...chunk }),
        this.filesystem
      )
      return { workspaceRelativePath, hostLabel: this.options.hostLabel }
    } catch (error) {
      await this.abort(page, transfer)
      throw error
    } finally {
      await this.removeOwnedTransferDirectory(transfer).catch(() => undefined)
    }
  }

  private async write(
    authority: ReturnType<typeof fileChannelAuthority>,
    chunk: {
      transferId: string
      filename: string
      contentBase64: string
      offset: number
      final: boolean
    }
  ): Promise<string | null> {
    const parsed = BrowserClientFileChannelWriteResult.safeParse(
      await this.options.transport.request(BROWSER_CLIENT_FILE_CHANNEL_WRITE_METHOD, {
        ...authority,
        ...chunk
      })
    )
    if (!parsed.success) {
      throw new Error('browser_client_download_chunk_rejected')
    }
    if (!chunk.final) {
      return null
    }
    if (!parsed.data.workspaceRelativePath) {
      throw new Error('browser_client_download_destination_missing')
    }
    return parsed.data.workspaceRelativePath
  }

  private abort(page: BrowserClientHostedPageInventory, transfer: StagedTransfer): Promise<void> {
    transfer.canceled = true
    // Cancellation and streaming failure may both abort the same transfer.
    transfer.aborting ??= this.dispatchAbort(page, transfer)
    return transfer.aborting
  }

  private async dispatchAbort(
    page: BrowserClientHostedPageInventory,
    transfer: StagedTransfer
  ): Promise<void> {
    await this.removeOwnedTransferDirectory(transfer).catch(() => undefined)
    if (!this.options.transport.available) {
      return
    }
    await this.options.transport
      .request(BROWSER_CLIENT_FILE_CHANNEL_ABORT_METHOD, {
        ...fileChannelAuthority(page),
        transferId: transfer.transferId
      })
      .catch(() => undefined)
  }
}

type StagedTransfer = {
  transferId: string
  directory: string
  stagingPath: string
  canceled: boolean
  aborting: Promise<void> | null
  begun: Promise<unknown>
}

function assertNotCanceled(transfer: StagedTransfer): void {
  if (transfer.canceled) {
    throw new Error('browser_client_download_canceled')
  }
}

function fileChannelAuthority(page: BrowserClientHostedPageInventory) {
  return {
    fileChannelProtocolVersion: BROWSER_CLIENT_FILE_CHANNEL_PROTOCOL_VERSION,
    authorityRuntimeId: page.authorityRuntimeId,
    authorityEpoch: page.authorityEpoch,
    browserHostClientId: page.browserHostClientId,
    browserHostGeneration: page.browserHostGeneration,
    browserPageId: page.browserPageId,
    pageHostGeneration: page.pageHostGeneration
  }
}
