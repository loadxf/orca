import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildPosixCommandPathLookupScript } from './posix-command-path-lookup'

type PosixShellRunner = {
  name: string
  run: (
    script: string,
    env: Record<string, string>
  ) => { status: number | null; stdout: string; stderr: string }
  toShellPath: (hostPath: string) => string
}

function toGitBashPath(hostPath: string): string {
  const normalized = hostPath.replace(/\\/g, '/')
  const match = /^([A-Za-z]):\/(.*)$/.exec(normalized)
  return match ? `/${match[1].toLowerCase()}/${match[2]}` : normalized
}

function discoverPosixRunners(): PosixShellRunner[] {
  const runners: PosixShellRunner[] = []
  if (process.platform === 'win32') {
    for (const candidate of [
      { name: 'git-bash', file: 'C:\\Program Files\\Git\\bin\\bash.exe' },
      { name: 'git-sh', file: 'C:\\Program Files\\Git\\usr\\bin\\sh.exe' }
    ]) {
      if (existsSync(candidate.file)) {
        runners.push({
          name: candidate.name,
          run: (script, env) => {
            const r = spawnSync(candidate.file, ['-s'], {
              encoding: 'utf8',
              input: script,
              env: { ...process.env, ...env },
              windowsHide: true
            })
            return { status: r.status, stdout: r.stdout, stderr: r.stderr }
          },
          toShellPath: toGitBashPath
        })
      }
    }
    return runners
  }

  for (const shell of ['/bin/sh', 'dash', 'bash', 'zsh']) {
    const check = spawnSync(shell, ['-c', 'exit 0'], { encoding: 'utf8' })
    if (check.status === 0) {
      runners.push({
        name: shell,
        run: (script, env) => {
          const r = spawnSync(shell, ['-s'], {
            encoding: 'utf8',
            input: script,
            env: { ...process.env, ...env }
          })
          return { status: r.status, stdout: r.stdout, stderr: r.stderr }
        },
        toShellPath: (hostPath) => hostPath
      })
    }
  }
  return runners
}

const POSIX_RUNNERS = discoverPosixRunners()

function makeExecutable(filePath: string): void {
  writeFileSync(filePath, '#!/bin/sh\nexit 0\n')
  if (process.platform !== 'win32') {
    chmodSync(filePath, 0o755)
  }
}

describe('buildPosixCommandPathLookupScript', () => {
  let tempDir: string | null = null

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true })
      tempDir = null
    }
  })

  it('does not rely on unquoted word splitting of _orca_win_mounts and preserves memoization', () => {
    const script = buildPosixCommandPathLookupScript(
      { kind: 'literal', value: 'codex' },
      { skipWindowsMountDirs: true }
    )
    expect(script).toContain('[ "${_orca_win_mounts+set}" = set ]')
    expect(script).not.toMatch(/for\s+_orca_win_mount\s+in\s+\$_orca_win_mounts\b/)
  })

  describe.skipIf(POSIX_RUNNERS.length === 0).each(POSIX_RUNNERS)(
    'under $name',
    ({ name, run, toShellPath }) => {
      it('skips multi-line _orca_win_mounts even without unquoted word splitting (zsh default)', () => {
        tempDir = mkdtempSync(join(tmpdir(), 'orca-path-lookup-'))
        const winMount = join(tempDir, 'win-mount')
        const winBin = join(winMount, 'bin')
        const otherMount = join(tempDir, 'other-mount')
        const siblingPrefix = join(tempDir, 'win-mount2', 'bin')
        const nativeBin = join(tempDir, 'native-bin')
        mkdirSync(winBin, { recursive: true })
        mkdirSync(otherMount, { recursive: true })
        mkdirSync(siblingPrefix, { recursive: true })
        mkdirSync(nativeBin, { recursive: true })
        makeExecutable(join(winBin, 'codex'))
        makeExecutable(join(nativeBin, 'codex'))
        makeExecutable(join(siblingPrefix, 'prefix-tool'))

        const lookupCodex = buildPosixCommandPathLookupScript(
          { kind: 'literal', value: 'codex' },
          { skipWindowsMountDirs: true }
        )
        const lookupPrefix = buildPosixCommandPathLookupScript(
          { kind: 'literal', value: 'prefix-tool' },
          { skipWindowsMountDirs: true }
        )
        const winMountPosix = toShellPath(winMount)
        const otherMountPosix = toShellPath(otherMount)
        const winBinPosix = toShellPath(winBin)
        const nativeBinPosix = toShellPath(nativeBin)
        const siblingPrefixPosix = toShellPath(siblingPrefix)

        // Setting IFS='' in sh/bash disables unquoted word splitting identically to zsh's default NO_SH_WORD_SPLIT.
        const ifsSetup = name === 'zsh' ? '' : "IFS=''"
        const driver = [
          'set -eu',
          ifsSetup,
          `_orca_win_mounts=$(printf '%s\\n%s' '${winMountPosix}' '${otherMountPosix}')`,
          '_orca_before=$_orca_win_mounts',
          `PATH='${winBinPosix}:${nativeBinPosix}:${siblingPrefixPosix}'`,
          lookupCodex,
          'printf "CODEX=%s\\n" "$resolved"',
          lookupPrefix,
          'printf "PREFIX=%s\\n" "$resolved"',
          '[ "$_orca_win_mounts" = "$_orca_before" ] && printf "MOUNTS_INTACT=1\\n"'
        ].join('\n')

        const result = run(driver, {})
        expect(result.status, result.stderr).toBe(0)
        expect(result.stdout.trim().split(/\r?\n/)).toEqual([
          `CODEX=${nativeBinPosix}/codex`,
          `PREFIX=${siblingPrefixPosix}/prefix-tool`,
          'MOUNTS_INTACT=1'
        ])
      })

      it('preserves lookup when _orca_win_mounts is empty, rejects directories, and honors empty PATH component fallback', () => {
        tempDir = mkdtempSync(join(tmpdir(), 'orca-path-invariants-'))
        const dirBin = join(tempDir, 'dir-bin')
        const nativeBin = join(tempDir, 'native-bin')
        const cwdDir = join(tempDir, 'cwd-dir')
        mkdirSync(join(dirBin, 'codex'), { recursive: true })
        mkdirSync(nativeBin, { recursive: true })
        mkdirSync(cwdDir, { recursive: true })
        makeExecutable(join(nativeBin, 'codex'))
        makeExecutable(join(cwdDir, 'cwd-tool'))

        const lookupCodex = buildPosixCommandPathLookupScript(
          { kind: 'literal', value: 'codex' },
          { skipWindowsMountDirs: true }
        )
        const lookupCwdTool = buildPosixCommandPathLookupScript(
          { kind: 'literal', value: 'cwd-tool' },
          { skipWindowsMountDirs: true }
        )
        const lookupVar = buildPosixCommandPathLookupScript(
          { kind: 'shell-variable', name: 'cmd' },
          { skipWindowsMountDirs: true }
        )
        const lookupNoSkip = buildPosixCommandPathLookupScript(
          { kind: 'literal', value: 'codex' },
          { skipWindowsMountDirs: false }
        )
        const lookupExplicit = buildPosixCommandPathLookupScript(
          { kind: 'literal', value: './cwd-tool' },
          { skipWindowsMountDirs: true }
        )
        const dirBinPosix = toShellPath(dirBin)
        const nativeBinPosix = toShellPath(nativeBin)
        const cwdDirPosix = toShellPath(cwdDir)

        const driver = [
          'set -eu',
          '_orca_win_mounts=',
          'awk() { echo "AWK_MUST_NOT_RUN" >&2; return 99; }',
          `PATH='${dirBinPosix}:${nativeBinPosix}'`,
          lookupCodex,
          'printf "EMPTY_MOUNTS=%s\\n" "$resolved"',
          'cmd=codex',
          lookupVar,
          'printf "SHELL_VAR=%s\\n" "$resolved"',
          lookupNoSkip,
          'printf "NO_SKIP=%s\\n" "$resolved"',
          `cd '${cwdDirPosix}'`,
          lookupExplicit,
          'printf "EXPLICIT=%s\\n" "$resolved"',
          `PATH=':${nativeBinPosix}'`,
          lookupCwdTool,
          'printf "CWD_TOOL=%s\\n" "$resolved"'
        ].join('\n')

        const result = run(driver, {})
        expect(result.status, result.stderr).toBe(0)
        expect(result.stdout.trim().split(/\r?\n/)).toEqual([
          `EMPTY_MOUNTS=${nativeBinPosix}/codex`,
          `SHELL_VAR=${nativeBinPosix}/codex`,
          `NO_SKIP=${nativeBinPosix}/codex`,
          `EXPLICIT=${cwdDirPosix}/./cwd-tool`,
          `CWD_TOOL=${cwdDirPosix}/./cwd-tool`
        ])
      })
    }
  )
})
