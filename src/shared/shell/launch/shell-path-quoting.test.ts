import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { agentImagePastePath } from '../../native-chat/input/composer/agent-image-paste-path'
import {
  canPasteImageDropPathRaw,
  formatImageDropPasteText
} from '../../terminal/input/image-path-paste'
import { shellEscapePath } from './shell-path-quoting'

const isWindows = process.platform === 'win32'

function parseStringArray(raw: string): string[] {
  const parsed: unknown = JSON.parse(raw)
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected JSON array, got: ${raw}`)
  }
  const items: string[] = []
  for (const item of parsed) {
    if (typeof item !== 'string') {
      throw new Error(`Expected string item in JSON array, got: ${raw}`)
    }
    items.push(item)
  }
  return items
}

function capturePowerShellArgv(escapedToken: string): string[] {
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `& ${JSON.stringify(process.execPath)} -e "console.log(JSON.stringify(process.argv.slice(1)))" ${escapedToken}`
    ],
    { encoding: 'utf8', windowsHide: true }
  )
  expect(result.status, result.stderr).toBe(0)
  return parseStringArray(result.stdout.trim())
}

function captureCmdArgv(escapedToken: string): string[] {
  const result = spawnSync(
    'cmd.exe',
    [
      '/d',
      '/s',
      '/c',
      `""${process.execPath}" -e "console.log(JSON.stringify(process.argv.slice(1)))" ${escapedToken}"`
    ],
    { encoding: 'utf8', windowsHide: true, windowsVerbatimArguments: true }
  )
  expect(result.status, result.stderr).toBe(0)
  return parseStringArray(result.stdout.trim())
}

describe('shellEscapePath', () => {
  it('neutralizes PowerShell subexpressions, variables, backticks, quotes, and newlines for Windows targets', () => {
    expect(shellEscapePath('C:\\Users\\alice\\Downloads\\report-$(calc).pdf', 'windows')).toBe(
      "'C:\\Users\\alice\\Downloads\\report-$(calc).pdf'"
    )
    expect(shellEscapePath('C:\\Users\\alice\\price$100.png', 'windows')).toBe(
      "'C:\\Users\\alice\\price$100.png'"
    )
    expect(shellEscapePath('C:\\Users\\alice\\a`nb.txt', 'windows')).toBe(
      "'C:\\Users\\alice\\a`nb.txt'"
    )
    expect(shellEscapePath('C:\\Users\\alice\\quote"here.txt', 'windows')).toBe(
      "'C:\\Users\\alice\\quote\"here.txt'"
    )
    expect(shellEscapePath('C:\\Users\\alice\\smart\u201D;calc#.txt', 'windows')).toBe(
      "'C:\\Users\\alice\\smart\u201D;calc#.txt'"
    )
    expect(shellEscapePath("C:\\Users\\O'Brien\\report-$(calc).pdf", 'windows')).toBe(
      "'C:\\Users\\O''Brien\\report-$(calc).pdf'"
    )
    expect(shellEscapePath('C:\\Users\\alice\\line1\n$(calc).txt', 'windows')).toBe(
      '"C:\\Users\\alice\\line1`n`$(calc).txt"'
    )
  })

  it('preserves plain Windows paths, double-quoted safe spaces/apostrophes, and POSIX single-quoting', () => {
    expect(shellEscapePath('C:\\Users\\alice\\plain-file_1.txt', 'windows')).toBe(
      'C:\\Users\\alice\\plain-file_1.txt'
    )
    expect(shellEscapePath('C:\\Users\\alice\\my file.txt', 'windows')).toBe(
      '"C:\\Users\\alice\\my file.txt"'
    )
    expect(shellEscapePath("C:\\Users\\O'Brien\\my photo.png", 'windows')).toBe(
      '"C:\\Users\\O\'Brien\\my photo.png"'
    )
    expect(shellEscapePath('@splat.txt', 'windows')).toBe('"@splat.txt"')
    expect(shellEscapePath('/tmp/report-$(calc).pdf', 'posix')).toBe("'/tmp/report-$(calc).pdf'")
    expect(shellEscapePath('/tmp/plain-file.txt', 'posix')).toBe('/tmp/plain-file.txt')
  })

  it('escapes Windows image drops with PowerShell metacharacters and rejects typographic quotes from raw paste', () => {
    expect(formatImageDropPasteText('C:\\Users\\alice\\price$100.png', 'windows')).toBe(
      "'C:\\Users\\alice\\price$100.png'"
    )
    expect(canPasteImageDropPathRaw('C:\\Users\\alice\\smart\u201Dshot.png', 'windows')).toBe(false)
    expect(formatImageDropPasteText('C:\\Users\\alice\\smart\u201Dshot.png', 'windows')).toBe(
      "'C:\\Users\\alice\\smart\u201Dshot.png'"
    )
    expect(canPasteImageDropPathRaw('@shot.png', 'windows')).toBe(false)
    expect(formatImageDropPasteText("C:\\Users\\O'Brien\\my shot.png", 'windows')).toBe(
      '"C:\\Users\\O\'Brien\\my shot.png"'
    )
    expect(formatImageDropPasteText('C:\\Users\\alice\\%TEMP%\\shot.png', 'cmd')).toBe(
      '"C:\\Users\\alice\\\\"^%"TEMP"^%"\\shot.png"'
    )
    expect(agentImagePastePath('codex', 'C:\\Users\\alice\\price$100.png')).toBe(
      "'C:\\Users\\alice\\price$100.png'"
    )
  })

  it.skipIf(!isWindows)(
    'delivers literal paths in live Windows PowerShell without evaluating subexpressions or escapes',
    () => {
      const cases = [
        'C:\\Users\\alice\\Downloads\\report-$(Write-Output INJECTED).pdf',
        'C:\\Users\\alice\\price$100.png',
        'C:\\Users\\alice\\a`nb.txt',
        "C:\\Users\\O'Brien\\report-$(Write-Output INJECTED).pdf",
        "C:\\Users\\O'Brien\\my photo.png",
        'C:\\Users\\alice\\my file.txt',
        '@splat.txt'
      ]
      for (const path of cases) {
        const escaped = shellEscapePath(path, 'windows')
        expect(capturePowerShellArgv(escaped)).toEqual([path])
      }
      // Verify typographic right double quote cannot break out of quotes and execute trailing commands.
      const typoPath = 'C:\\Users\\alice\\smart\u201D; Write-Output INJECTED #'
      const typoResult = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Write-Output ${shellEscapePath(typoPath, 'windows')}`
        ],
        { encoding: 'utf8', windowsHide: true }
      )
      expect(typoResult.status, typoResult.stderr).toBe(0)
      expect(typoResult.stdout.trim().split(/\r?\n/)).toHaveLength(1)
    }
  )

  it.skipIf(!isWindows)(
    'preserves %VAR% and spaces literally in live cmd.exe when targetShell is cmd',
    () => {
      const cases = [
        'C:\\Users\\alice\\%USERNAME%\\file.txt',
        'C:\\Users\\alice\\100% done.txt',
        'C:\\Users\\alice\\my file.txt',
        'C:\\Users\\alice\\My Folder\\',
        'C:\\Users\\alice\\a&b|c(d).txt'
      ]
      for (const path of cases) {
        const escaped = shellEscapePath(path, 'cmd')
        expect(captureCmdArgv(escaped)).toEqual([path])
      }
    }
  )
})
