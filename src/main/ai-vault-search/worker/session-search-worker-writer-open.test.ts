import './session-search-worker.test-fixture'
import { mkdtempSync, readdirSync, readlinkSync, rmSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import SyncDatabase from '../../sqlite/sync-database'
import { SessionSearchStore } from '../storage/session-search-store'
import {
  SessionSearchOperationError,
  SessionSearchWorkerClient
} from './session-search-worker-client'

const dirs: string[] = []
const clients: SessionSearchWorkerClient[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'orca-search-writer-open-'))
  dirs.push(dir)
  return dir
}

function createValidSearchDb(dbPath: string): void {
  const store = new SessionSearchStore(dbPath)
  store.close()
}

function createSeedFailingSearchDb(dbPath: string): void {
  createValidSearchDb(dbPath)
  const db = new SyncDatabase(dbPath)
  try {
    db.prepare('DELETE FROM meta WHERE key = ?').run('fts_deleted_rows')
    db.exec(`
      CREATE TRIGGER fail_seed_deleted_rows BEFORE INSERT ON meta
      WHEN NEW.key = 'fts_deleted_rows'
      BEGIN
        SELECT RAISE(ABORT, 'forced seed failure');
      END;
    `)
  } finally {
    db.close()
  }
}

function createSnapshotFailingSearchDb(dbPath: string): void {
  createValidSearchDb(dbPath)
  const db = new SyncDatabase(dbPath)
  try {
    // Keep schema_version = 8 and query schema intact so SessionSearchStore opens cleanly,
    // then break snapshot()'s SELECT on sessions.content_hash.
    db.exec(`
      DROP TABLE sessions;
      CREATE TABLE sessions(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        agent TEXT NOT NULL,
        session_id TEXT NOT NULL,
        file_path TEXT NOT NULL,
        codex_home TEXT,
        title TEXT NOT NULL,
        cwd TEXT,
        cwd_key TEXT,
        branch TEXT,
        created_at TEXT,
        updated_at TEXT,
        message_count INTEGER NOT NULL DEFAULT 0,
        resume_command TEXT NOT NULL
      );
    `)
  } finally {
    db.close()
  }
}

function openFileDescriptorsPointingTo(targetPath: string): string[] {
  if (process.platform !== 'linux') {
    return []
  }
  const matches: string[] = []
  for (const entry of readdirSync('/proc/self/fd')) {
    try {
      const link = readlinkSync(`/proc/self/fd/${entry}`)
      if (link === targetPath || link.startsWith(`${targetPath} `)) {
        matches.push(link)
      }
    } catch {
      // Descriptor closed concurrently.
    }
  }
  return matches
}

afterEach(async () => {
  for (const client of clients.splice(0)) {
    client.stop()
    await client.retired()
  }
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('session search store and worker writer open cleanup', () => {
  it('closes the SQLite handle when SessionSearchStore constructor fails after opening the database', () => {
    const dir = makeTempDir()
    const dbPath = join(dir, 'seed-broken.db')
    createSeedFailingSearchDb(dbPath)

    expect(() => new SessionSearchStore(dbPath)).toThrow('forced seed failure')

    expect(openFileDescriptorsPointingTo(dbPath)).toEqual([])
    expect(() => unlinkSync(dbPath)).not.toThrow()
  })

  it('closes the newly opened writer store when snapshot fails during worker open', async () => {
    const dir = makeTempDir()
    const dbPath = join(dir, 'snapshot-broken.db')
    createSnapshotFailingSearchDb(dbPath)

    const client = new SessionSearchWorkerClient()
    clients.push(client)

    await expect(
      client.request({ op: 'open', path: dbPath, reader: false, cutoff: null })
    ).rejects.toThrow(SessionSearchOperationError)

    await expect(client.request({ op: 'sync' })).rejects.toThrow('Search writer is not open')
    expect(openFileDescriptorsPointingTo(dbPath)).toEqual([])
    // While the worker is still alive, deleting the broken DB must not fail with EBUSY.
    expect(() => unlinkSync(dbPath)).not.toThrow()

    // Rebuilding a valid DB at the same path opens cleanly on the same live worker.
    createValidSearchDb(dbPath)
    await expect(
      client.request({ op: 'open', path: dbPath, reader: false, cutoff: null })
    ).resolves.toMatchObject({ id: expect.any(Number), snapshot: [] })
  })

  it('closes the previous writer store when reopening on another path or when reopen fails', async () => {
    const dir = makeTempDir()
    const firstDbPath = join(dir, 'first.db')
    const secondDbPath = join(dir, 'second.db')
    const brokenDbPath = join(dir, 'broken.db')
    createValidSearchDb(firstDbPath)
    createValidSearchDb(secondDbPath)
    createSnapshotFailingSearchDb(brokenDbPath)

    const client = new SessionSearchWorkerClient()
    clients.push(client)

    await client.request({ op: 'open', path: firstDbPath, reader: false, cutoff: null })
    await client.request({ op: 'open', path: secondDbPath, reader: false, cutoff: null })

    expect(openFileDescriptorsPointingTo(firstDbPath)).toEqual([])
    expect(() => unlinkSync(firstDbPath)).not.toThrow()

    await expect(
      client.request({ op: 'open', path: brokenDbPath, reader: false, cutoff: null })
    ).rejects.toThrow(SessionSearchOperationError)

    await expect(client.request({ op: 'sync' })).rejects.toThrow('Search writer is not open')
    expect(openFileDescriptorsPointingTo(secondDbPath)).toEqual([])
    expect(openFileDescriptorsPointingTo(brokenDbPath)).toEqual([])
    expect(() => unlinkSync(secondDbPath)).not.toThrow()
    expect(() => unlinkSync(brokenDbPath)).not.toThrow()
  })
})
