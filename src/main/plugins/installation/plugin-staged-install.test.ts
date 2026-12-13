import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readPluginCurrentPointer } from './plugin-current-pointer'
import { installPluginFromLocalPath, readPluginLockfile } from './plugin-install'
import { stagePluginLocalInstall } from './plugin-staged-install'

const roots: string[] = []

async function tempRoot(prefix: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), prefix))
  roots.push(root)
  return root
}

async function writePluginSource(
  root: string,
  panelHtml: string,
  version = '1.0.0'
): Promise<void> {
  await writeFile(
    join(root, 'orca-plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'demo',
      publisher: 'samples',
      name: 'Demo',
      version,
      engines: { orca: '>=1.0.0' },
      pluginApi: 1,
      contributes: {
        panels: [{ id: 'panel', title: 'Panel', entry: 'panel.html' }],
        commands: [],
        events: []
      },
      capabilities: []
    })
  )
  await writeFile(join(root, 'panel.html'), panelHtml)
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

describe('stagePluginLocalInstall', () => {
  it('aborts before publishing when the local folder changes after staging (fresh install)', async () => {
    const pluginsDir = await tempRoot('orca-staged-local-plugins-')
    const sourceDir = await tempRoot('orca-staged-local-source-')
    await writePluginSource(sourceDir, '<h1>Reviewed</h1>')

    const staged = await stagePluginLocalInstall({
      pluginsDir,
      path: sourceDir,
      hostVersion: '1.4.0'
    })

    // Mutate the local source between staging/approval and install().
    await writeFile(join(sourceDir, 'panel.html'), '<h1>Tampered</h1>')
    const result = await staged.install()

    expect(result).toEqual({
      ok: false,
      error: 'the plugin folder changed while it was being installed; run again'
    })
    await expect(readPluginCurrentPointer(join(pluginsDir, staged.pluginKey))).resolves.toBeNull()
    expect((await readPluginLockfile(pluginsDir)).plugins[staged.pluginKey]).toBeUndefined()
    expect(existsSync(join(pluginsDir, staged.pluginKey))).toBe(false)
  })

  it('preserves CURRENT, lockfile, installedAt, and rollback history when an update changes after staging', async () => {
    const pluginsDir = await tempRoot('orca-staged-local-upgrade-')
    const sourceDir = await tempRoot('orca-staged-local-upgrade-src-')

    await writePluginSource(sourceDir, '<h1>V0</h1>', '1.0.0')
    const v0 = await installPluginFromLocalPath({
      pluginsDir,
      sourcePath: sourceDir,
      hostVersion: '1.4.0'
    })
    expect(v0.ok).toBe(true)
    if (!v0.ok) {
      return
    }

    await writePluginSource(sourceDir, '<h1>V1</h1>', '1.1.0')
    const v1 = await installPluginFromLocalPath({
      pluginsDir,
      sourcePath: sourceDir,
      hostVersion: '1.4.0'
    })
    expect(v1.ok).toBe(true)
    if (!v1.ok) {
      return
    }
    const lockBefore = await readPluginLockfile(pluginsDir)
    const installedAtBefore = lockBefore.plugins[v1.pluginKey]?.installedAt

    await writePluginSource(sourceDir, '<h1>V2</h1>', '1.2.0')
    const staged = await stagePluginLocalInstall({
      pluginsDir,
      path: sourceDir,
      hostVersion: '1.4.0'
    })
    await writePluginSource(sourceDir, '<h1>V3-Tampered</h1>', '1.2.0')

    const failed = await staged.install()
    expect(failed).toEqual({
      ok: false,
      error: 'the plugin folder changed while it was being installed; run again'
    })

    const pluginDir = join(pluginsDir, v1.pluginKey)
    await expect(readPluginCurrentPointer(pluginDir)).resolves.toBe(v1.contentHash)
    const lockAfter = await readPluginLockfile(pluginsDir)
    expect(lockAfter.plugins[v1.pluginKey]?.contentHash).toBe(v1.contentHash)
    expect(lockAfter.plugins[v1.pluginKey]?.installedAt).toBe(installedAtBefore)
    // Prior rollback version V0 must remain intact (not pruned).
    expect(existsSync(join(pluginDir, v0.contentHash))).toBe(true)

    // Unmodified re-staging succeeds and preserves installedAt.
    const cleanStaged = await stagePluginLocalInstall({
      pluginsDir,
      path: sourceDir,
      hostVersion: '1.4.0'
    })
    const installed = await cleanStaged.install()
    expect(installed).toMatchObject({ ok: true, contentHash: cleanStaged.contentHash })
    await expect(readPluginCurrentPointer(pluginDir)).resolves.toBe(cleanStaged.contentHash)
    const lockFinal = await readPluginLockfile(pluginsDir)
    expect(lockFinal.plugins[v1.pluginKey]?.installedAt).toBe(installedAtBefore)
  })
})
