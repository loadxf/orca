import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  buildAiVaultResumeCommand,
  buildAiVaultResumeShellCommand
} from './ai-vault-resume-command'

const isWindows = process.platform === 'win32'
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'orca-ai-vault-resume-'))
  tempDirs.push(dir)
  return dir
}

function runInCmd(command: string, env: NodeJS.ProcessEnv = {}) {
  return spawnSync('cmd.exe', ['/d', '/s', '/c', `"${command}"`], {
    encoding: 'utf8',
    windowsHide: true,
    windowsVerbatimArguments: true,
    env: { ...process.env, ORCA_TEST_SECRET: 'LEAKED_SECRET', ...env }
  })
}

function runInPowerShell(command: string, env: NodeJS.ProcessEnv = {}) {
  return spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, ORCA_TEST_SECRET: 'LEAKED_SECRET', ...env }
  })
}

function parseJsonProbe(raw: string): { cwd: string; argv: string[]; codexHome: string | null } {
  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Expected JSON object, got: ${raw}`)
  }
  const record = Object.fromEntries(Object.entries(parsed))
  if (typeof record.cwd !== 'string' || !Array.isArray(record.argv)) {
    throw new Error(`Unexpected probe payload: ${raw}`)
  }
  const argv: string[] = []
  for (const entry of record.argv) {
    if (typeof entry !== 'string') {
      throw new Error(`Expected string argv item, got: ${raw}`)
    }
    argv.push(entry)
  }
  const codexHome = typeof record.codexHome === 'string' ? record.codexHome : null
  return { cwd: record.cwd, argv, codexHome }
}

describe('buildAiVaultResumeCommand Windows cmd quoting and wrapping', () => {
  it('does not double inner quotes inside persisted win32 cmd /d /s /c commands', () => {
    const command = buildAiVaultResumeCommand({
      agent: 'claude',
      sessionId: 'sess_123',
      cwd: 'C:\\Users\\Ada\\My Project',
      platform: 'win32'
    })
    expect(command).toBe(
      'cmd /d /s /c "cd /d "C:\\Users\\Ada\\My Project" && claude --resume "sess_123""'
    )
  })

  it('escapes %VAR% and trailing backslashes for cmd arguments without breaking POSIX or PowerShell', () => {
    const cmdLine = buildAiVaultResumeCommand({
      agent: 'claude',
      sessionId: '%ORCA_TEST_SECRET%',
      cwd: 'C:\\Users\\Ada\\%ORCA_TEST_SECRET%',
      platform: 'win32',
      shell: 'cmd'
    })
    expect(cmdLine).toBe(
      'cd /d "C:\\Users\\Ada\\"^%"ORCA_TEST_SECRET"^% && claude --resume ^%"ORCA_TEST_SECRET"^%'
    )

    const trailingBackslash = buildAiVaultResumeCommand({
      agent: 'omp',
      sessionId: 'id-1',
      resumeFilePath: 'C:\\Users\\Ada\\folder\\',
      cwd: null,
      platform: 'win32',
      shell: 'cmd'
    })
    expect(trailingBackslash).toBe('omp --resume "C:\\Users\\Ada\\folder\\\\"')

    const posixLine = buildAiVaultResumeCommand({
      agent: 'codex',
      sessionId: 'sess-1',
      cwd: '/tmp/my repo',
      codexHome: '/tmp/codex home',
      platform: 'linux',
      clearEnvNames: ['CODEX_HOME', 'ORCA_CODEX_HOME']
    })
    expect(posixLine).toBe(
      "cd '/tmp/my repo' && CODEX_HOME='/tmp/codex home' env -u ORCA_CODEX_HOME codex resume 'sess-1'"
    )

    const psLine = buildAiVaultResumeShellCommand({
      resumeCommand: "claude --resume 'sess-1'",
      cwd: 'C:\\Users\\Ada\\My Project',
      platform: 'win32',
      shell: 'powershell',
      codexHome: 'C:\\Users\\Ada\\.codex',
      clearEnvNames: ['ORCA_CODEX_HOME']
    })
    expect(psLine).toBe(
      "Remove-Item Env:ORCA_CODEX_HOME -ErrorAction SilentlyContinue; Set-Location -LiteralPath 'C:\\Users\\Ada\\My Project'; $env:CODEX_HOME='C:\\Users\\Ada\\.codex'; claude --resume 'sess-1'"
    )
  })

  it.skipIf(!isWindows)(
    'prevents command injection and %VAR% expansion in live cmd.exe and PowerShell for persisted win32 commands',
    () => {
      const root = makeTempDir()
      const dumpJs = join(root, 'dump.js')
      writeFileSync(
        dumpJs,
        'console.log(JSON.stringify({cwd:process.cwd(),argv:process.argv.slice(2),codexHome:process.env.CODEX_HOME??null}));\n'
      )
      const override = `"${process.execPath}" "${dumpJs}"`
      const shimPath = join(root, 'orca-fake-agent.cmd')
      writeFileSync(shimPath, `@echo off\r\n"${process.execPath}" "${dumpJs}" %*\r\n`)
      const shimEnv = { PATH: `${root};${process.env.PATH ?? ''}` }

      // 0. Plain path with spaces uses direct cmd /d /s /c without doubled quotes and works in both cmd.exe and PowerShell.
      const plainCwd = join(root, 'My Project')
      mkdirSync(plainCwd, { recursive: true })
      const plainCmd = buildAiVaultResumeCommand({
        agent: 'codex',
        sessionId: 'sess_plain_123',
        cwd: plainCwd,
        platform: 'win32',
        commandOverride: 'orca-fake-agent'
      })
      expect(plainCmd).toBe(
        `cmd /d /s /c "cd /d "${plainCwd}" && orca-fake-agent resume "sess_plain_123""`
      )
      for (const [shellName, result] of [
        ['cmd', runInCmd(plainCmd, shimEnv)],
        ['powershell', runInPowerShell(plainCmd, shimEnv)]
      ] as const) {
        expect(result.status, `${shellName} failed for plain wrapper: ${result.stderr}`).toBe(0)
        const probe = parseJsonProbe(result.stdout.trim())
        expect(probe.cwd.toLowerCase()).toBe(plainCwd.toLowerCase())
        expect(probe.argv).toEqual(['resume', 'sess_plain_123'])
      }

      // 1. Non-existent cwd with command injection must NEVER execute `echo INJECTED`.
      const injectedCwdCmd = buildAiVaultResumeCommand({
        agent: 'claude',
        sessionId: 'sess_1',
        cwd: 'C:\\nonexistent-orca-dir & echo INJECTED',
        platform: 'win32',
        commandOverride: override
      })
      const injCmdResult = runInCmd(injectedCwdCmd)
      expect(injCmdResult.status).not.toBe(0)
      expect(injCmdResult.stdout).not.toContain('INJECTED')
      const injPsResult = runInPowerShell(injectedCwdCmd)
      expect(injPsResult.status).not.toBe(0)
      expect(injPsResult.stdout).not.toContain('INJECTED')

      // 2. Real hostile directories, session IDs, and CODEX_HOME values execute accurately in both cmd.exe and PowerShell.
      const cases = [
        {
          dirName: 'My Project',
          sessionId: 'sess_plain',
          codexHome: join(root, 'My Codex')
        },
        {
          dirName: 'a & echo INJECTED',
          sessionId: 'id & echo INJECTED',
          codexHome: join(root, 'home & echo INJECTED')
        },
        {
          dirName: '%ORCA_TEST_SECRET%',
          sessionId: '%ORCA_TEST_SECRET%',
          codexHome: join(root, '%ORCA_TEST_SECRET%')
        },
        {
          dirName: 'Program Files (x86)',
          sessionId: 'a" & echo INJECTED',
          codexHome: join(root, 'a" & %ORCA_TEST_SECRET%')
        },
        {
          dirName: 'dir $(Write-Output INJECTED)',
          sessionId: 'C:\\trailing\\slash\\',
          codexHome: null
        }
      ]

      for (const testCase of cases) {
        const cwd = join(root, testCase.dirName)
        mkdirSync(cwd, { recursive: true })
        const command = buildAiVaultResumeCommand({
          agent: 'codex',
          sessionId: testCase.sessionId,
          cwd,
          codexHome: testCase.codexHome,
          platform: 'win32',
          commandOverride: override
        })

        for (const [shellName, result] of [
          ['cmd', runInCmd(command)],
          ['powershell', runInPowerShell(command)]
        ] as const) {
          expect(
            result.status,
            `${shellName} failed for ${testCase.dirName}: ${result.stderr}`
          ).toBe(0)
          expect(result.stdout).not.toContain('LEAKED_SECRET')
          const probe = parseJsonProbe(result.stdout.trim())
          expect(probe.cwd.toLowerCase()).toBe(cwd.toLowerCase())
          expect(probe.argv).toEqual(['resume', testCase.sessionId])
          expect(probe.codexHome).toBe(testCase.codexHome)
        }
      }
    }
  )

  it.skipIf(!isWindows)(
    'prevents %VAR% expansion, trailing-backslash breakout, and set/cd injection in live interactive cmd.exe',
    () => {
      const root = makeTempDir()
      const dumpJs = join(root, 'dump.js')
      writeFileSync(
        dumpJs,
        'console.log(JSON.stringify({cwd:process.cwd(),argv:process.argv.slice(2),codexHome:process.env.CODEX_HOME??null}));\n'
      )
      const override = `"${process.execPath}" "${dumpJs}"`

      const cases = [
        {
          dirName: '%ORCA_TEST_SECRET%',
          sessionId: '%ORCA_TEST_SECRET%',
          codexHome: join(root, '%ORCA_TEST_SECRET%')
        },
        {
          dirName: 'a & echo INJECTED',
          sessionId: 'C:\\Users\\Ada\\dir\\',
          codexHome: join(root, 'home & echo INJECTED\\')
        },
        {
          dirName: 'sub dir',
          sessionId: 'a" & echo INJECTED',
          codexHome: join(root, 'q" & %ORCA_TEST_SECRET%')
        }
      ]

      for (const testCase of cases) {
        const cwd = join(root, testCase.dirName)
        mkdirSync(cwd, { recursive: true })
        const command = buildAiVaultResumeCommand({
          agent: 'codex',
          sessionId: testCase.sessionId,
          cwd,
          codexHome: testCase.codexHome,
          platform: 'win32',
          shell: 'cmd',
          commandOverride: override
        })
        const result = runInCmd(command)
        expect(result.status, `cmd failed for ${testCase.dirName}: ${result.stderr}`).toBe(0)
        expect(result.stdout).not.toContain('LEAKED_SECRET')
        const probe = parseJsonProbe(result.stdout.trim())
        expect(probe.cwd.toLowerCase()).toBe(cwd.toLowerCase())
        expect(probe.argv).toEqual(['resume', testCase.sessionId])
        expect(probe.codexHome).toBe(testCase.codexHome)
      }

      // Hostile quote in cwd must not break out of cd /d.
      const brokenQuoteCwd = buildAiVaultResumeCommand({
        agent: 'claude',
        sessionId: 'sess_1',
        cwd: 'C:\\nonexistent" & echo INJECTED',
        platform: 'win32',
        shell: 'cmd',
        commandOverride: override
      })
      const quoteResult = runInCmd(brokenQuoteCwd)
      expect(quoteResult.status).not.toBe(0)
      expect(quoteResult.stdout).not.toContain('INJECTED')
    }
  )
})
