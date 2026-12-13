import { createHash, randomUUID } from 'node:crypto'
import { isPermissionError } from './permission-errors'

export const KEPT_NAME_ATTEMPTS = 16

export function getGuardedOperationHeldPath(targetPath: string): string {
  return `${targetPath}.orca-guarded`
}

export function createGuardedTempPath(targetPath: string, suffix = 'tmp'): string {
  return `${targetPath}.${process.pid}.${randomUUID()}.${suffix}`
}

export function contentDigestPrefix(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 16)
}

export function keptCandidatePath(targetPath: string, digest: string, attempt: number): string {
  if (attempt === 0) {
    return targetPath
  }
  const suffix = attempt > 1 ? `-${attempt - 1}` : ''
  return `${targetPath}.orca-kept-${digest}${suffix}`
}

export function isErrnoCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code
}

export function canRepairWindowsDirAcl(error: unknown): boolean {
  return isPermissionError(error) && process.platform === 'win32'
}
