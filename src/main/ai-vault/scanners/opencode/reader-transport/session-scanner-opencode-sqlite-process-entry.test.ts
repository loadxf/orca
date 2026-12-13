import { build } from 'esbuild'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  OPENCODE_FIXTURE_EPOCH_MS,
  writeOpenCodeSqliteDatabase
} from '../sqlite/session-scanner-opencode-sqlite-fixture'
import { createOpenCodeSqliteProcessClient } from './session-scanner-opencode-sqlite-process-client'

let bundleRoot: string
let entryBundlePath: string

beforeAll(async () => {
  bundleRoot = mkdtempSync(join(tmpdir(), 'orca-opencode-process-entry-'))
  entryBundlePath = join(bundleRoot, 'opencode-sqlite-reader.cjs')
  await build({
    entryPoints: [
      resolve(
        'src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-entry.ts'
      )
    ],
    outfile: entryBundlePath,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
    logLevel: 'silent'
  })
})

afterAll(() => {
  rmSync(bundleRoot, { recursive: true, force: true })
})

describe('OpenCode SQLite process reader entry', () => {
  it('handles fork-coverage requests without crashing and keeps serving subsequent requests', async () => {
    const dbDir = mkdtempSync(join(tmpdir(), 'orca-opencode-fork-coverage-'))
    let unexpectedExits = 0
    const client = createOpenCodeSqliteProcessClient({
      executable: process.execPath,
      args: [entryBundlePath],
      onUnexpectedExit: () => {
        unexpectedExits += 1
      }
    })
    try {
      const dbPath = join(dbDir, 'opencode.db')
      writeOpenCodeSqliteDatabase(dbPath, [
        { id: 'ses_source', turns: [{ role: 'user', parts: ['origin'] }] },
        {
          id: 'ses_fork',
          turns: [
            { role: 'user', parts: ['first'] },
            { role: 'assistant', parts: ['reply'] },
            { role: 'user', parts: ['second'] }
          ]
        }
      ])

      const coverage = await client.readForkCoverage({
        dbPath,
        sessionId: 'ses_fork',
        sourceSessionId: 'ses_source'
      })
      expect(coverage).toEqual([
        `ses_fork-msg-0-${OPENCODE_FIXTURE_EPOCH_MS + 60_000}`,
        `ses_fork-msg-2-${OPENCODE_FIXTURE_EPOCH_MS + 180_000}`
      ])
      expect(unexpectedExits).toBe(0)

      const stored = await client.readStoredSessionIds({
        dbPath,
        sessionIds: ['ses_source', 'ses_fork', 'ses_missing']
      })
      expect(stored.sort()).toEqual(['ses_fork', 'ses_source'])
      expect(unexpectedExits).toBe(0)
    } finally {
      client.dispose()
      rmSync(dbDir, { recursive: true, force: true })
    }
  })

  it('exits with code 1 on malformed fork-coverage requests missing sourceSessionId', async () => {
    const exitCode = await new Promise<number | null>((resolveExit, rejectExit) => {
      const child = spawn(process.execPath, [entryBundlePath], {
        stdio: ['pipe', 'pipe', 'pipe']
      })
      child.on('error', rejectExit)
      child.on('exit', (code) => resolveExit(code))
      child.stdin.write(
        `${JSON.stringify({ id: 1, kind: 'fork-coverage', dbPath: '/tmp/opencode.db', sessionId: 'ses_fork' })}\n`
      )
    })
    expect(exitCode).toBe(1)
  })
})
