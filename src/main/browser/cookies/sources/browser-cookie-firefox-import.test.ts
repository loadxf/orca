import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  session: {
    fromPartition: vi.fn()
  }
}))

import { importCookiesFromFirefox } from './browser-cookie-firefox-import'
import type { DetectedBrowser } from './browser-cookie-source-profiles'

const roots: string[] = []

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'orca-firefox-cookie-test-'))
  roots.push(dir)
  return dir
}

function firefoxBrowser(cookiesPath: string): DetectedBrowser {
  return {
    family: 'firefox',
    label: 'Firefox',
    cookiesPath,
    profiles: [{ name: 'default-release', directory: 'abc.default-release' }],
    selectedProfile: 'abc.default-release'
  }
}

function snapshotTempImportDirs(): Set<string> {
  return new Set(
    readdirSync(tmpdir(), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('orca-cookie-import-'))
      .map((entry) => entry.name)
  )
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('importCookiesFromFirefox', () => {
  it('closes DatabaseSync before removing temp dir and returns structured failure when moz_cookies is missing', async () => {
    const dir = tempDir()
    const cookiesPath = join(dir, 'cookies.sqlite')
    const db = new DatabaseSync(cookiesPath)
    db.exec('CREATE TABLE unrelated (id INTEGER PRIMARY KEY)')
    db.close()

    const beforeDirs = snapshotTempImportDirs()
    const result = await importCookiesFromFirefox(
      firefoxBrowser(cookiesPath),
      'persist:firefox-test',
      {}
    )
    const afterDirs = snapshotTempImportDirs()
    const leaked = [...afterDirs].filter((entry) => !beforeDirs.has(entry))

    expect(result).toMatchObject({
      ok: false,
      reasonCode: 'importFailedTryClosing',
      reasonParams: { browser: 'Firefox' }
    })
    expect(leaked).toEqual([])
  })

  it('closes DatabaseSync and removes temp dir cleanly on a corrupt SQLite file', async () => {
    const dir = tempDir()
    const cookiesPath = join(dir, 'cookies.sqlite')
    writeFileSync(cookiesPath, 'not a valid sqlite database')

    const beforeDirs = snapshotTempImportDirs()
    const result = await importCookiesFromFirefox(
      firefoxBrowser(cookiesPath),
      'persist:firefox-corrupt',
      {}
    )
    const afterDirs = snapshotTempImportDirs()
    const leaked = [...afterDirs].filter((entry) => !beforeDirs.has(entry))

    expect(result).toMatchObject({
      ok: false,
      reasonCode: 'importFailedTryClosing',
      reasonParams: { browser: 'Firefox' }
    })
    expect(leaked).toEqual([])
  })

  it('preserves noCookies, noValidCookies, and databaseCopyFailed results without leaking temp dirs', async () => {
    const dir = tempDir()

    const missingPath = join(dir, 'missing.sqlite')
    const beforeMissing = snapshotTempImportDirs()
    const missingResult = await importCookiesFromFirefox(
      firefoxBrowser(missingPath),
      'persist:firefox-missing',
      {}
    )
    expect(missingResult).toMatchObject({
      ok: false,
      reasonCode: 'databaseCopyFailed',
      reasonParams: { browser: 'Firefox' }
    })
    expect([...snapshotTempImportDirs()].filter((entry) => !beforeMissing.has(entry))).toEqual([])

    const emptyPath = join(dir, 'empty.sqlite')
    const emptyDb = new DatabaseSync(emptyPath)
    emptyDb.exec(
      'CREATE TABLE moz_cookies (name TEXT, value TEXT, host TEXT, path TEXT, expiry INTEGER, isSecure INTEGER, isHttpOnly INTEGER, sameSite INTEGER)'
    )
    emptyDb.close()
    const beforeEmpty = snapshotTempImportDirs()
    const emptyResult = await importCookiesFromFirefox(
      firefoxBrowser(emptyPath),
      'persist:firefox-empty',
      {}
    )
    expect(emptyResult).toMatchObject({
      ok: false,
      reasonCode: 'noCookies',
      reasonParams: { browser: 'Firefox' }
    })
    expect([...snapshotTempImportDirs()].filter((entry) => !beforeEmpty.has(entry))).toEqual([])

    const expiredPath = join(dir, 'expired.sqlite')
    const expiredDb = new DatabaseSync(expiredPath)
    expiredDb.exec(
      "CREATE TABLE moz_cookies (name TEXT, value TEXT, host TEXT, path TEXT, expiry INTEGER, isSecure INTEGER, isHttpOnly INTEGER, sameSite INTEGER); INSERT INTO moz_cookies VALUES ('sid', 'abc', 'example.com', '/', 1, 1, 1, 0)"
    )
    expiredDb.close()
    const beforeExpired = snapshotTempImportDirs()
    const expiredResult = await importCookiesFromFirefox(
      firefoxBrowser(expiredPath),
      'persist:firefox-expired',
      {}
    )
    expect(expiredResult).toMatchObject({
      ok: false,
      reasonCode: 'noValidCookies',
      reasonParams: { browser: 'Firefox' }
    })
    expect([...snapshotTempImportDirs()].filter((entry) => !beforeExpired.has(entry))).toEqual([])
  })
})
