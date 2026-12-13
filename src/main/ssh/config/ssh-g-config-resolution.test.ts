import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { siteConfigMayRestrictHostKeys, splitIncludeArguments } from './ssh-g-config-resolution'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'orca-ssh-site-config-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('siteConfigMayRestrictHostKeys', () => {
  it('inspects Include= and Include = drop-ins for StrictHostKeyChecking', async () => {
    for (const directive of [
      'Include=ssh_config.d/*.conf',
      'Include = ssh_config.d/*.conf',
      'Include =ssh_config.d/*.conf',
      'Include= ssh_config.d/*.conf'
    ]) {
      const dir = await makeTempDir()
      await mkdir(join(dir, 'ssh_config.d'), { recursive: true })
      await writeFile(join(dir, 'ssh_config.d', 'strict.conf'), 'StrictHostKeyChecking yes\n')
      const siteConfig = join(dir, 'ssh_config')
      await writeFile(siteConfig, `${directive}\n`)

      expect(await siteConfigMayRestrictHostKeys([siteConfig]), directive).toBe(true)
    }
  })

  it('preserves whitespace-separated paths containing = and ignores comments and absent files', async () => {
    const dir = await makeTempDir()
    await writeFile(join(dir, 'a=b.conf'), 'StrictHostKeyChecking yes\n')
    const withEqualsPath = join(dir, 'ssh_config_eq')
    await writeFile(withEqualsPath, 'Include a=b.conf\n')
    expect(await siteConfigMayRestrictHostKeys([withEqualsPath])).toBe(true)

    await writeFile(join(dir, 'benign=b.conf'), 'ServerAliveInterval 30\n')
    const benignConfig = join(dir, 'ssh_config_benign')
    await writeFile(
      benignConfig,
      [
        '# Include=a=b.conf',
        '# StrictHostKeyChecking yes',
        'Include benign=b.conf',
        'Include=missing.conf'
      ].join('\n')
    )
    expect(await siteConfigMayRestrictHostKeys([benignConfig])).toBe(false)
    expect(await siteConfigMayRestrictHostKeys([join(dir, 'nonexistent_ssh_config')])).toBe(false)
  })

  it('fails closed on unsupported Include= globs, tokens, and unterminated quotes', async () => {
    for (const directive of [
      'Include=ssh_config.d/?.conf',
      'Include=~/extra.conf',
      'Include=%d/extra.conf',
      'Include="unterminated.conf'
    ]) {
      const dir = await makeTempDir()
      const siteConfig = join(dir, 'ssh_config')
      await writeFile(siteConfig, `${directive}\n`)
      expect(await siteConfigMayRestrictHostKeys([siteConfig]), directive).toBe(true)
    }
    expect(splitIncludeArguments(String.raw`C:\ProgramData\ssh\conf.d\*.conf`, true)).toEqual([
      String.raw`C:\ProgramData\ssh\conf.d\*.conf`
    ])
  })
})
