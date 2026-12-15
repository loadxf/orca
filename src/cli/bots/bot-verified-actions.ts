import { createHash } from 'node:crypto'
import { open } from 'node:fs/promises'
import { basename } from 'node:path'
import {
  assertGitHubImage,
  GITHUB_IMAGE_MAX_BYTES
} from '../../shared/github/attachments/image-attachment'
import { CLIPBOARD_IMAGE_UPLOAD_CHUNK_BASE64_CHARS } from '../../shared/rpc-contract/clipboard/clipboard-params'
import { getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { printResult } from '../output/command-result-output'
import { callBots } from './bot'

export const BOT_VERIFIED_ACTION_HANDLERS: Record<string, CommandHandler> = {
  'bot tidy-now': async ({ client, flags, json }) => {
    const result = await callBots(client, 'bots.tidyUp.now', {
      botId: getRequiredStringFlag(flags, 'bot')
    })
    printResult(result, json, () => 'Tidy-up was queued.')
  },
  'bot github-attach': async ({ client, flags, json }) => {
    rejectRemoteSelectionFlags(flags, 'Upload from the local bot chat.')
    const repository = getRequiredStringFlag(flags, 'repo')
    const [owner, repo] = repository.split('/')
    if (!owner || !repo || !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository)) {
      throw new Error('Name the GitHub repository as owner/repo.')
    }
    const path = getRequiredStringFlag(flags, 'file')
    const contentType = getRequiredStringFlag(flags, 'content-type')
    const file = await open(path, 'r')
    const bytes = await (async () => {
      try {
        const { size } = await file.stat()
        assertGitHubImage(contentType, size)
        const buffer = Buffer.alloc(Math.min(size + 1, GITHUB_IMAGE_MAX_BYTES + 1))
        const { bytesRead } = await file.read(buffer)
        if (bytesRead !== size) {
          throw new Error('The attachment changed while it was being staged.')
        }
        return buffer.subarray(0, size)
      } finally {
        await file.close()
      }
    })()
    const content = bytes.toString('base64')
    const {
      result: { uploadId }
    } = await client.call<{ uploadId: string }>('clipboard.startImageUpload', {
      expectedBase64Length: content.length
    })
    try {
      for (
        let offset = 0;
        offset < content.length;
        offset += CLIPBOARD_IMAGE_UPLOAD_CHUNK_BASE64_CHARS
      ) {
        await client.call('clipboard.appendImageUploadChunk', {
          uploadId,
          offset,
          contentBase64: content.slice(offset, offset + CLIPBOARD_IMAGE_UPLOAD_CHUNK_BASE64_CHARS)
        })
      }
      const result = await client.call<{ url: string }>('github.uploadAttachment', {
        uploadId,
        target: { kind: 'slug', owner, repo },
        fileName: basename(path),
        contentType,
        contentSha256: createHash('sha256').update(bytes).digest('hex')
      })
      printResult(result, json, ({ url }) => url)
    } finally {
      await client.call('clipboard.abortImageUpload', { uploadId }).catch(() => undefined)
    }
  }
}
