import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { readRegularFileVersion, replaceScopedLocalFile } from './scoped-atomic-file-replacement'

it('keeps the concurrent file and restores the original if approval is withdrawn before publication', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'orca-scoped-replacement-'))
  try {
    const path = join(dir, 'SOUL.md')
    await writeFile(path, 'Reviewed baseline\n')
    const stale = await readRegularFileVersion(path)
    await writeFile(path, 'A concurrent write\n')
    const allow = async () => {}
    expect(await replaceScopedLocalFile(path, stale, 'Draft\n', allow, () => {})).toBe(false)
    expect(await readFile(path, 'utf8')).toBe('A concurrent write\n')

    const current = await readRegularFileVersion(path)
    let checks = 0
    const checkParent = async () => {
      checks += 1
    }
    const beforeEffect = () => {
      if (checks === 2) {
        throw new Error('Approval withdrawn')
      }
    }
    await expect(
      replaceScopedLocalFile(path, current, 'Draft\n', checkParent, beforeEffect)
    ).rejects.toThrow('Approval withdrawn')
    expect(await readFile(path, 'utf8')).toBe('A concurrent write\n')
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
})
