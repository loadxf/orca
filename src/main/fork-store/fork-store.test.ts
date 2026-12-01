import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Project } from '../../shared/project/project-types'
import type { ForkBotsHost } from '../fork-bots/fork-project-bots'
import { readBotMemorySharing, setBotMemorySharing } from '../fork-bots/fork-memory-sharing'
import { ForkStore, forkStoreFile, loadForkStore } from './fork-store'
import {
  carryForkProjectAfterTransfer,
  copyForkProjectRecords,
  removeForkProjectRecords
} from './fork-store-project-carry'

function project(id: string, sourceRepoIds: string[], updatedAt = 1): Project {
  return { id, displayName: id, badgeColor: '', sourceRepoIds, createdAt: 1, updatedAt }
}

function memoryStore(): ForkStore {
  return ForkStore.inMemory()
}

describe('fork store project data', () => {
  it('follows the project when Orca replaces its id', () => {
    const store = memoryStore()
    store.followProjects([project('repo:r1', ['r1']), project('repo:r2', ['r2'])])
    store.write('project-settings', 'repo:r1', { instructions: 'ship it' }, 'repo:r1')
    store.write('chat-project', 'chat-a', { filedAt: 5 }, 'repo:r1')
    store.write('chat-project', 'chat-b', { filedAt: 6 }, 'repo:r2')

    const remapped = store.followProjects([
      project('github:acme/app', ['r1'], 2),
      project('repo:r2', ['r2'])
    ])

    expect([...remapped]).toEqual([['repo:r1', 'github:acme/app']])
    expect(store.read('project-settings', 'repo:r1')).toBeUndefined()
    expect(store.read('project-settings', 'github:acme/app')).toEqual({ instructions: 'ship it' })
    expect(store.list('chat-project')).toEqual([
      { key: 'chat-a', projectId: 'github:acme/app', value: { filedAt: 5 } },
      { key: 'chat-b', projectId: 'repo:r2', value: { filedAt: 6 } }
    ])
  })

  it('keeps a bot’s chosen memory-sharing projects on the project when Orca replaces its id', () => {
    const store = memoryStore()
    const projects = [project('repo:r1', ['r1']), project('repo:r2', ['r2'])]
    const host: ForkBotsHost = {
      getProjects: () => projects,
      getProjectHostSetups: () => [],
      getBots: () => [{ id: 'bot-a' }]
    }
    store.followProjects(projects)
    setBotMemorySharing(
      store,
      host,
      { kind: 'owner' },
      {
        botId: 'bot-a',
        mode: 'chosen',
        bots: [],
        projects: ['repo:r1', 'repo:r2']
      }
    )

    store.followProjects([project('github:acme/app', ['r1'], 2), project('repo:r2', ['r2'])])

    expect(readBotMemorySharing(store, 'bot-a').projects).toEqual(['github:acme/app', 'repo:r2'])
  })

  it('carries a moved project into the other profile and out of the source', () => {
    const source = memoryStore()
    const target = memoryStore()
    source.write('project-settings', 'p-src', { leader: 'bot-1' }, 'p-src')
    source.write('chat-project', 'chat-a', {}, 'p-src')
    source.write('chat-project', 'chat-z', {}, 'p-other')

    expect(copyForkProjectRecords(source, target, 'p-src', 'p-dst')).toBe(2)
    removeForkProjectRecords(source, 'p-src')

    expect(target.read('project-settings', 'p-dst')).toEqual({ leader: 'bot-1' })
    expect(target.list('chat-project')).toEqual([{ key: 'chat-a', projectId: 'p-dst', value: {} }])
    expect(source.listForProject('p-src')).toEqual([])
    expect(source.list('chat-project')).toEqual([
      { key: 'chat-z', projectId: 'p-other', value: {} }
    ])
  })

  it('moves the saved project data between profile files after a transfer', async () => {
    const userDataPath = mkdtempSync(join(tmpdir(), 'orca-fork-store-'))
    try {
      for (const profileId of ['source', 'target']) {
        mkdirSync(join(userDataPath, 'profiles', profileId), { recursive: true })
      }
      const source = await loadForkStore('source', userDataPath)
      source.followProjects([project('p-src', ['repo-1'])])
      source.write('project-settings', 'p-src', { leader: 'bot-1' }, 'p-src')
      await source.flush()

      await carryForkProjectAfterTransfer({
        userDataPath,
        activeProfileId: 'some-other-profile',
        result: {
          status: 'transferred',
          mode: 'move',
          sourceProfileId: 'source',
          targetProfileId: 'target',
          sourceRepoId: 'repo-1',
          targetRepoId: 'repo-2',
          targetProjectId: 'p-dst'
        }
      })

      const target = await ForkStore.load(forkStoreFile('target', userDataPath))
      const reloadedSource = await ForkStore.load(forkStoreFile('source', userDataPath))
      expect(target.read('project-settings', 'p-dst')).toEqual({ leader: 'bot-1' })
      expect(reloadedSource.listForProject('p-src')).toEqual([])
    } finally {
      rmSync(userDataPath, { recursive: true, force: true })
    }
  })

  it('keeps both projects when two transfers into one closed profile overlap', async () => {
    const userDataPath = mkdtempSync(join(tmpdir(), 'orca-fork-store-'))
    try {
      for (const [profileId, projectId, repoId] of [
        ['source-a', 'p-a', 'repo-a'],
        ['source-b', 'p-b', 'repo-b']
      ]) {
        mkdirSync(join(userDataPath, 'profiles', profileId), { recursive: true })
        const source = await loadForkStore(profileId, userDataPath)
        source.followProjects([project(projectId, [repoId])])
        source.write('project-settings', projectId, { from: profileId }, projectId)
        await source.flush()
      }
      mkdirSync(join(userDataPath, 'profiles', 'target'), { recursive: true })
      // A large target file keeps both reads of it in flight together, as two real transfers can be.
      const filed = Object.fromEntries(
        Array.from({ length: 20_000 }, (_, index) => [
          `chat-${index}`,
          { projectId: 'p-old', value: { filedAt: index } }
        ])
      )
      writeFileSync(
        forkStoreFile('target', userDataPath),
        JSON.stringify({ version: 1, records: { 'chat-project': filed }, projects: [] })
      )
      const into = (sourceProfileId: string, sourceRepoId: string, targetProjectId: string) =>
        carryForkProjectAfterTransfer({
          userDataPath,
          activeProfileId: 'some-other-profile',
          result: {
            status: 'transferred',
            mode: 'copy',
            sourceProfileId,
            targetProfileId: 'target',
            sourceRepoId,
            targetRepoId: `${sourceRepoId}-copy`,
            targetProjectId
          }
        })

      await Promise.all([into('source-a', 'repo-a', 'p-a2'), into('source-b', 'repo-b', 'p-b2')])

      const target = await ForkStore.load(forkStoreFile('target', userDataPath))
      expect(target.read('project-settings', 'p-a2')).toEqual({ from: 'source-a' })
      expect(target.read('project-settings', 'p-b2')).toEqual({ from: 'source-b' })
    } finally {
      rmSync(userDataPath, { recursive: true, force: true })
    }
  })

  it('carries a project moved into a closed profile on to a third one', async () => {
    const userDataPath = mkdtempSync(join(tmpdir(), 'orca-fork-store-'))
    try {
      for (const profileId of ['a', 'b', 'c']) {
        mkdirSync(join(userDataPath, 'profiles', profileId), { recursive: true })
      }
      const a = await loadForkStore('a', userDataPath)
      a.followProjects([project('p-a', ['repo-a'])])
      a.write('project-settings', 'p-a', { leader: 'bot-1' }, 'p-a')
      await a.flush()
      const move = (from: string, to: string, sourceRepoId: string, targetRepoId: string) =>
        carryForkProjectAfterTransfer({
          userDataPath,
          activeProfileId: 'some-other-profile',
          result: {
            status: 'transferred',
            mode: 'move',
            sourceProfileId: from,
            targetProfileId: to,
            sourceRepoId,
            targetRepoId,
            targetProjectId: `p-${to}`
          }
        })

      await move('a', 'b', 'repo-a', 'repo-b')
      await move('b', 'c', 'repo-b', 'repo-c')

      const b = await ForkStore.load(forkStoreFile('b', userDataPath))
      const c = await ForkStore.load(forkStoreFile('c', userDataPath))
      expect(b.listForProject('p-b')).toEqual([])
      expect(c.read('project-settings', 'p-c')).toEqual({ leader: 'bot-1' })
      // Opened later, with Orca's id for the project changed in the meantime, it still follows.
      c.followProjects([project('github:acme/app', ['repo-c'], 2)])
      await c.flush()
      expect(c.read('project-settings', 'github:acme/app')).toEqual({ leader: 'bot-1' })
    } finally {
      rmSync(userDataPath, { recursive: true, force: true })
    }
  })
})
