import { DatabaseSync } from 'node:sqlite'
import { browserCookieImportFailure } from '../../../../shared/browser/cookies/browser-cookie-import-failure-copy'
import { copyFileSync, existsSync, mkdtempSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BrowserCookieImportResult } from '../../../../shared/browser/workspaces/browser-workspace-types'
import { readFirefoxRowPartition } from './browser-cookie-source-partition'
import { importValidatedCookies } from '../imports/import-validated-cookies'
import { cookieImportTarget } from '../storage/browser-cookie-session-target'
import type { CookieImportOptions } from '../imports/cookie-import-contracts'
import { databaseSameSite, deriveUrl, type ValidatedCookie } from './browser-cookie-validation'
import type { DetectedBrowser } from './browser-cookie-source-profiles'
import { diag } from '../browser-cookie-import-diagnostics'
import { isMacPrivacyDenial } from './browser-cookie-macos-privacy-denial'

async function removeTempImportDir(dir: string): Promise<void> {
  try {
    // Windows may retain SQLite handles briefly after close; retry cleanup without masking results.
    await rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 })
  } catch {
    /* best-effort cleanup */
  }
}

export async function importCookiesFromFirefox(
  browser: DetectedBrowser,
  targetPartition: string,
  options: CookieImportOptions
): Promise<BrowserCookieImportResult> {
  diag(`importCookiesFromFirefox: partition="${targetPartition}"`)

  const tmpDir = mkdtempSync(join(tmpdir(), 'orca-cookie-import-'))
  const tmpCookiesPath = join(tmpDir, 'cookies.sqlite')

  try {
    copyFileSync(browser.cookiesPath, tmpCookiesPath)
    for (const suffix of ['-wal', '-shm'] as const) {
      const sidecar = browser.cookiesPath + suffix
      if (existsSync(sidecar)) {
        try {
          copyFileSync(sidecar, tmpCookiesPath + suffix)
        } catch {
          /* Sidecars may disappear while Firefox updates its database. */
        }
      }
    }
  } catch (err) {
    await removeTempImportDir(tmpDir)
    const code = isMacPrivacyDenial(err) ? 'macFullDiskAccess' : 'databaseCopyFailed'
    return browserCookieImportFailure(code, { browser: 'Firefox' })
  }

  try {
    let firefoxColumns: Set<string>
    let rows: Record<string, unknown>[]
    let db: InstanceType<typeof DatabaseSync> | null = null
    try {
      db = new DatabaseSync(tmpCookiesPath, { readOnly: true })
      // Older Firefox schemas lack the server-declared partition column.
      firefoxColumns = new Set(
        db
          .prepare('PRAGMA table_info(moz_cookies)')
          .all()
          .flatMap((column) => (typeof column.name === 'string' ? [column.name] : []))
      )
      const partitionColumn = firefoxColumns.has('isPartitionedAttributeSet')
        ? ', isPartitionedAttributeSet'
        : ''
      rows = db
        .prepare(
          `SELECT name, value, host, path, expiry, isSecure, isHttpOnly, sameSite${partitionColumn} FROM moz_cookies`
        )
        .all()
    } finally {
      try {
        db?.close()
      } catch {
        /* best-effort */
      }
      await removeTempImportDir(tmpDir)
    }

    diag(`  Firefox source has ${rows.length} cookies`)
    if (rows.length === 0) {
      return browserCookieImportFailure('noCookies', { browser: 'Firefox' })
    }

    const now = Math.floor(Date.now() / 1000)
    const validated: ValidatedCookie[] = []
    for (const row of rows) {
      const name = typeof row.name === 'string' ? row.name : ''
      const domain = typeof row.host === 'string' ? row.host : ''
      if (!name || !domain) {
        continue
      }
      const expiry = typeof row.expiry === 'number' ? row.expiry : 0
      if (expiry > 0 && expiry < now) {
        continue
      }

      const secure = row.isSecure === 1
      const url = deriveUrl(domain, secure)
      if (!url) {
        continue
      }

      validated.push({
        url,
        name,
        value: typeof row.value === 'string' ? row.value : '',
        domain,
        path: typeof row.path === 'string' && row.path ? row.path : '/',
        secure,
        httpOnly: row.isHttpOnly === 1,
        sameSite: databaseSameSite(typeof row.sameSite === 'number' ? row.sameSite : -1),
        expirationDate: expiry > 0 ? expiry : undefined,
        partition: readFirefoxRowPartition(row, firefoxColumns)
      })
    }

    if (validated.length === 0) {
      return browserCookieImportFailure('noValidCookies', { browser: 'Firefox' })
    }

    return await importValidatedCookies(
      validated,
      rows.length,
      cookieImportTarget(targetPartition),
      options
    )
  } catch (err) {
    diag(`  Firefox import failed: ${String(err)}`)
    return browserCookieImportFailure('importFailedTryClosing', { browser: 'Firefox' })
  }
}
