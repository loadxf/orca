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
  const dir = mkdtempSync(join(tmpdir(), 'orca-search-reader-open-'))
  dirs.push(dir)
  return dir
}

function createUninitializedDb(dbPath: string): void {
  const db = new SyncDatabase(dbPath)
  try {
    db.exec('CREATE TABLE placeholder (id INTEGER PRIMARY KEY)')
  } finally {
    db.close()
  }
}

function createValidSearchDb(dbPath: string): void {
  const store = new SessionSearchStore(dbPath)
  store.close()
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

describe('session search worker reader open cleanup', () => {
  it('closes the SQLite handle on failed reader opens so the database file is not locked or leaked', async () => {
    const dir = makeTempDir()
    const dbPath = join(dir, 'broken.db')
    createUninitializedDb(dbPath)

    const client = new SessionSearchWorkerClient()
    clients.push(client)

    await expect(
      client.request({ op: 'open', path: dbPath, reader: true, cutoff: null })
    ).rejects.toThrow(SessionSearchOperationError)
    await expect(
      client.request({ op: 'open', path: dbPath, reader: true, cutoff: null })
    ).rejects.toThrow(SessionSearchOperationError)

    expect(openFileDescriptorsPointingTo(dbPath)).toEqual([])
    // While the worker is still alive, deleting the broken DB must not fail with EBUSY.
    expect(() => unlinkSync(dbPath)).not.toThrow()

    // Rebuilding a valid index at the same path succeeds on the same live worker.
    createValidSearchDb(dbPath)
    await expect(
      client.request({ op: 'open', path: dbPath, reader: true, cutoff: null })
    ).resolves.toMatchObject({ id: expect.any(Number) })
    const queryResult = await client.request({
      op: 'query',
      request: { query: 'hello', limit: 10 }
    })
    const searchResult = queryResult.result
    if (searchResult?.kind !== 'results') {
      throw new Error(`Expected search results, got: ${searchResult?.kind ?? 'undefined'}`)
    }
    expect(searchResult.hits).toEqual([])
  })

  it('closes any previous reader and clears engine when a subsequent reader open fails', async () => {
    const dir = makeTempDir()
    const validDbPath = join(dir, 'valid.db')
    const brokenDbPath = join(dir, 'broken.db')
    createValidSearchDb(validDbPath)
    createUninitializedDb(brokenDbPath)

    const client = new SessionSearchWorkerClient()
    clients.push(client)

    await client.request({ op: 'open', path: validDbPath, reader: true, cutoff: null })
    await expect(
      client.request({ op: 'open', path: brokenDbPath, reader: true, cutoff: null })
    ).rejects.toThrow(SessionSearchOperationError)

    await expect(
      client.request({ op: 'query', request: { query: 'hello', limit: 10 } })
    ).rejects.toThrow('Search reader is not open')

    expect(openFileDescriptorsPointingTo(validDbPath)).toEqual([])
    expect(openFileDescriptorsPointingTo(brokenDbPath)).toEqual([])
    expect(() => unlinkSync(validDbPath)).not.toThrow()
    expect(() => unlinkSync(brokenDbPath)).not.toThrow()
  })
})
