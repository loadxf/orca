import { link, lstat, readFile, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { isDefinitiveAbsence } from '../../shared/errors/definitive-filesystem-absence'
import { renameFileWithWindowsRetryAsync } from '../../shared/file-write/windows-retry-file-operations'
import { durableWriteTempPath, syncDirectory, writeTempFileDurable } from './durable-file-write'
import { runSerializedLocalFileWrite } from './local-file-io/local-disk-write-precondition'

export async function readRegularFileVersion(
  path: string
): Promise<{ bytes: Buffer; mode: number; identity: string | null } | null> {
  try {
    const stats = await lstat(path, { bigint: true })
    if (!stats.isFile()) {
      throw new Error('The approved file is not a regular file.')
    }
    return {
      bytes: await readFile(path),
      mode: Number(stats.mode & 0o777n),
      identity: stats.ino === 0n ? null : `${stats.dev}:${stats.ino}:${stats.birthtimeNs}`
    }
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      return null
    }
    throw error
  }
}

function destinationExists(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EEXIST'
}

async function restoreHeldVersion(held: string, target: string): Promise<void> {
  try {
    await link(held, target)
  } catch (error) {
    if (destinationExists(error)) {
      // A concurrent save owns the target. Keep the old bytes beside it for recovery.
      return
    }
    throw error
  }
  await rm(held)
}

export function replaceScopedLocalFile(
  path: string,
  previous: Awaited<ReturnType<typeof readRegularFileVersion>>,
  text: string,
  checkParent: () => Promise<void>,
  beforeEffect: () => void,
  publication?: {
    stage: (identity: string | null) => Promise<void>
    published: () => void
  }
): Promise<boolean> {
  return runSerializedLocalFileWrite(
    path,
    async () => {
      const staged = durableWriteTempPath(path)
      const held = durableWriteTempPath(path, 'held')
      const probe = durableWriteTempPath(path, 'link')
      let originalHeld = false
      let published = false
      try {
        await writeTempFileDurable(staged, text, previous?.mode)
        if (publication) {
          await publication.stage((await readRegularFileVersion(staged))?.identity ?? null)
        }
        if (previous) {
          // A volume that cannot publish without clobbering must not move the active version.
          await link(staged, probe)
          await rm(probe)
        }
        await checkParent()
        beforeEffect()
        if (previous) {
          if (
            !(await renameFileWithWindowsRetryAsync(path, held, () => {
              beforeEffect()
              return true
            }))
          ) {
            return false
          }
          originalHeld = true
          const moved = await readRegularFileVersion(held)
          if (!moved?.bytes.equals(previous.bytes) || moved.mode !== previous.mode) {
            return false
          }
        }
        await checkParent()
        beforeEffect()
        await link(staged, path)
        published = true
        publication?.published()
        await syncDirectory(dirname(path))
        return true
      } catch (error) {
        if (destinationExists(error) || isDefinitiveAbsence(error)) {
          return false
        }
        throw error
      } finally {
        try {
          if (originalHeld && published) {
            await rm(held).catch(() => {
              console.warn(
                '[filesystem] An approved replacement was published. Its temporary rollback copy could not be removed.'
              )
            })
          } else if (originalHeld) {
            await restoreHeldVersion(held, path)
          }
        } finally {
          await Promise.allSettled([rm(staged, { force: true }), rm(probe, { force: true })])
        }
      }
    },
    () => false
  )
}
