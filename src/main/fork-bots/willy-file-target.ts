import { lstat } from 'node:fs/promises'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../shared/execution-host/execution-host'
import type { RpcContext } from '../runtime/rpc/core'
import { permitsWillyOrdinaryOperation } from '../fork-assistant/willy-ordinary-operations'
import { willyAuthority } from '../fork-assistant/willy-owner-authority'
import { getProfileUserDataPath } from '../orca-profiles/profile-storage-paths'
import {
  extractFileTargetPaths,
  pathVariantsAsync,
  variantsOverlapHome
} from './bot-home-path-containment'
import { forkCallerOf } from './fork-caller'

function privatePath(candidate: string): boolean {
  return candidate.split(/[/\\]+/).some((entry) => {
    const name = process.platform === 'win32' ? entry.replace(/[. ]+$/, '') : entry
    return (
      /^(?:\.git|\.orca|\.ssh|\.claude|\.codex|\.env(?:\..+)?)$/i.test(name) ||
      (process.platform === 'win32' && /[:~]/.test(name) && !/^[a-z]:$/i.test(name))
    )
  })
}

export async function assertWillyFileTarget(
  method: string,
  params: unknown,
  ctx: RpcContext,
  hostId: ExecutionHostId,
  root: string
): Promise<void> {
  if (
    !permitsWillyOrdinaryOperation(method, params) ||
    !willyAuthority(forkCallerOf(ctx), method)
  ) {
    return
  }
  if (hostId !== LOCAL_EXECUTION_HOST_ID) {
    throw new Error('Choose a file on this computer.')
  }
  const privateRoot = await pathVariantsAsync(getProfileUserDataPath())
  for (const path of extractFileTargetPaths(method, params, root)) {
    const candidates = await pathVariantsAsync(path)
    if (candidates.some(privatePath) || variantsOverlapHome(privateRoot, candidates)) {
      throw new Error('Use the dedicated Orca command for protected files.')
    }
    if (method === 'files.copy' || method === 'files.rename') {
      const stat = await lstat(path).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
          throw error
        }
        return undefined
      })
      if (stat && !stat.isFile()) {
        throw new Error(
          'Choose an ordinary file. Directory and symlink transfers use the existing confirmation flow.'
        )
      }
    }
  }
}
