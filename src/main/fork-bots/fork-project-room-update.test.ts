// Adding bots from a project room's member picker is adding them to the project (plan 7). These run the
// real file-backed ForkStore, the real SQLite group store and the real room sync and membership code;
// only the agent session boundary (starting and closing a bot's background session) is faked.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import { BotFailureError } from '../../shared/bots/bot-failure-copy'
import { projectRoomPick } from '../../shared/bots/bot-group-pick'
import { MAX_PROJECT_BOTS } from '../../shared/fork-bots/fork-bots-settings-types'
import type { Project, ProjectHostSetup } from '../../shared/project/project-types'
import { ForkStore } from '../fork-store/fork-store'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { FORK_OWNER_ONLY } from './fork-owner-only'

const boundary = vi.hoisted(() => ({
  store: null as unknown,
  catalog: null as unknown,
  /** Bot ids whose session start waits for its promise. */
  held: new Map<string, Promise<void>>(),
  failStart: new Set<string>(),
  started: 0
}))

vi.mock('./fork-handover', () => ({
  forkSettingsIfReady: () => ({ store: boundary.store, catalog: boundary.catalog })
}))
vi.mock('../bots/bot-chat-session', () => ({
  requireStructuredHost: () => ({
    journalReads: async () => ({
      operationWindow: async () => ({ snapshot: { items: [], submissions: [] } })
    })
  }),
  startBotSession: async (_runtime: unknown, bot: Bot) => {
    await boundary.held.get(bot.id)
    if (boundary.failStart.has(bot.id)) {
      throw new Error(`session for ${bot.id} would not start`)
    }
    boundary.started += 1
    return `session-${bot.id}-${boundary.started}`
  }
}))
vi.mock('../bots/bot-mail-chat', () => ({ closeMemberChat: async () => undefined }))
vi.mock('../bots/bot-group-member-chat-names', () => ({
  nameBotGroupMemberChats: async () => undefined
}))

const { runtimeBotGroups } = await import('../bots/bot-group-runtime')
const { addProjectBots, readAssignedBots, setBotProject, setProjectBots } =
  await import('./fork-project-bots')
const { forkProjectRoomUpdate, PROJECT_ROOM_OTHER_COMPUTER } =
  await import('./fork-project-room-update')
const { PROJECT_ROOM_FOLLOWS_SETTINGS } = await import('./fork-project-room-guard')
const { syncProjectRoomNow } = await import('./fork-project-room-sync')
const { withProjectRooms } = await import('./fork-project-room-listing')

const OWNER = { kind: 'owner' } as const
const OWNER_CALL = { caller: { kind: 'desktop' } }
const BOT_CALL = { caller: { kind: 'local-cli' } }

function projectOf(id: string, name: string): Project {
  return {
    id,
    displayName: name,
    badgeColor: '',
    sourceRepoIds: [`repo-${id}`],
    createdAt: 1,
    updatedAt: 1
  }
}
const setupOf = (projectId: string): ProjectHostSetup => ({
  id: `setup-${projectId}`,
  projectId,
  hostId: 'local',
  repoId: `repo-${projectId}`,
  path: `/work/${projectId}`,
  displayName: projectId,
  setupState: 'ready',
  setupMethod: 'legacy-repo',
  createdAt: 1,
  updatedAt: 1
})

const APP = 'github:acme/app'
const OTHER = 'github:acme/other'
const projects = [projectOf(APP, 'app'), projectOf(OTHER, 'other')]
const botIds = ['a', 'b', 'c', 'd', ...Array.from({ length: 30 }, (_, i) => `x${i}`)].map(
  (id) => `bot-${id}`
)

type World = ReturnType<typeof openWorld>

const dirs: string[] = []
const databases: OrchestrationDb[] = []

/** One profile on disk: the fork store file and the orchestration database. */
function openWorld(dir: string, forkStore: ForkStore) {
  const orchestration = new OrchestrationDb(join(dir, 'orchestration.db'))
  databases.push(orchestration)
  const bots = botIds.map((id) => ({ id, name: id, hostId: 'local', agent: 'claude' }) as Bot)
  const catalog = {
    getProjects: () => projects,
    getProjectHostSetups: () => projects.map((project) => setupOf(project.id)),
    getBots: () => bots
  }
  boundary.store = forkStore
  boundary.catalog = catalog
  let homes = 0
  const runtime = {
    getOrchestrationDb: () => orchestration,
    notifyBotGroupsChanged: () => undefined,
    deleteFolderWorkspace: async () => undefined,
    bots: {
      enabled: () => true,
      assertEnabled: () => undefined,
      list: () => bots,
      createGroupHome: async () => {
        homes += 1
        return { folder: `group-${homes}`, folderWorkspaceId: `home-${homes}` }
      }
    }
  }
  const groups = runtimeBotGroups(runtime as never)
  return {
    dir,
    forkStore,
    orchestration,
    groups,
    runtime,
    call: (caller: object) => ({ ...caller, runtime }) as never
  }
}

async function newWorld(): Promise<World> {
  const dir = mkdtempSync(join(tmpdir(), 'room-update-'))
  dirs.push(dir)
  return openWorld(dir, await ForkStore.load(join(dir, 'fork-store.json')))
}

/** The same profile after a restart: both files read back from disk. */
async function reopen(world: World): Promise<World> {
  await world.forkStore.flush()
  world.orchestration.close()
  return openWorld(world.dir, await ForkStore.load(join(world.dir, 'fork-store.json')))
}

beforeEach(() => {
  boundary.held.clear()
  boundary.failStart.clear()
  boundary.started = 0
})
afterEach(() => {
  for (const database of databases.splice(0)) {
    try {
      database.close()
    } catch {
      // Already closed by a reopen.
    }
  }
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

/** Project Settings assigning bots to a project, and the room following it. */
async function settle(world: World, projectId: string, ids: string[]) {
  setProjectBots(world.forkStore, boundary.catalog as never, OWNER, { projectId, botIds: ids })
  await syncProjectRoomNow(world.groups, projectId)
}

const roomId = (world: World): string => {
  const room = world.forkStore.list('project-room').find((record) => record.projectId === APP)
  if (!room) {
    throw new Error('no project room')
  }
  return (room.value as { groupId: string }).groupId
}
const roomNow = (world: World) => world.groups.store.get(roomId(world))
const memberIds = (world: World) => roomNow(world).members.map((member) => member.botId)
const assigned = (world: World, projectId = APP) =>
  readAssignedBots(world.forkStore, boundary.catalog as never, projectId)

/** A picker's update: the room's members plus `add`, at the revision the picker was opened on. */
function pick(world: World, add: string[], extra: Record<string, unknown> = {}, revision?: number) {
  const group = roomNow(world)
  return {
    groupId: group.id,
    revision: revision ?? group.revision,
    botIds: [...group.members.map((member) => member.botId), ...add],
    ...extra
  } as never
}

describe('adding bots from a project room picker (real storage and room sync)', () => {
  it('adds to the project and the room, advances the revision, and survives a restart', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    const before = roomNow(world)

    const updated = await forkProjectRoomUpdate(
      world.call(OWNER_CALL),
      pick(world, ['bot-b', 'bot-c'])
    )

    expect(updated?.members.map((member) => member.botId)).toEqual(['bot-a', 'bot-b', 'bot-c'])
    expect(updated?.projectRoom).toEqual({ projectId: APP, projectName: 'app' })
    expect(updated?.revision).toBeGreaterThan(before.revision)
    expect(assigned(world)).toEqual(['bot-a', 'bot-b', 'bot-c'])

    const restarted = await reopen(world)
    expect(assigned(restarted)).toEqual(['bot-a', 'bot-b', 'bot-c'])
    expect(memberIds(restarted)).toEqual(['bot-a', 'bot-b', 'bot-c'])
    expect(roomNow(restarted).revision).toBe(updated?.revision)
    expect(
      withProjectRooms(restarted.runtime as never, [roomNow(restarted)])[0].projectRoom
    ).toEqual({ projectId: APP, projectName: 'app' })
  })

  it('lists no project for a standalone group, and leaves its update to the usual path', async () => {
    const world = await newWorld()
    const standalone = await world.groups.create({ name: 'Crew', botIds: ['bot-a'] })

    expect(withProjectRooms(world.runtime as never, [standalone])[0].projectRoom).toBeUndefined()
    await expect(
      forkProjectRoomUpdate(world.call(OWNER_CALL), {
        groupId: standalone.id,
        revision: standalone.revision,
        botIds: ['bot-a', 'bot-b']
      } as never)
    ).resolves.toBeNull()
    expect(assigned(world)).toEqual([])
  })

  it('refuses a draft made before a bot was removed in Settings, and never puts that bot back', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a', 'bot-b'])
    const staleRevision = roomNow(world).revision
    // The picker opened here, holding a and b. Settings then removes b.
    setBotProject(world.forkStore, boundary.catalog as never, OWNER, {
      botId: 'bot-b',
      projectId: APP,
      assigned: false
    })
    await syncProjectRoomNow(world.groups, APP)
    expect(memberIds(world)).toEqual(['bot-a'])

    const stale = {
      groupId: roomId(world),
      revision: staleRevision,
      botIds: ['bot-a', 'bot-b', 'bot-c']
    } as never
    await expect(forkProjectRoomUpdate(world.call(OWNER_CALL), stale)).rejects.toBeInstanceOf(
      BotFailureError
    )
    expect(assigned(world)).toEqual(['bot-a'])
    expect(memberIds(world)).toEqual(['bot-a'])

    // A picker opened afterwards adds only c; b stays out.
    await forkProjectRoomUpdate(world.call(OWNER_CALL), pick(world, ['bot-c']))
    expect(assigned(world)).toEqual(['bot-a', 'bot-c'])
    expect(memberIds(world)).toEqual(['bot-a', 'bot-c'])
  })

  it('keeps a Settings tick made after a room add (a per-bot change applied on the host)', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    await forkProjectRoomUpdate(world.call(OWNER_CALL), pick(world, ['bot-b']))
    // A Settings window that last saw only [a] ticks c: it sends c, not a list.
    setBotProject(world.forkStore, boundary.catalog as never, OWNER, {
      botId: 'bot-c',
      projectId: APP,
      assigned: true
    })
    await syncProjectRoomNow(world.groups, APP)
    expect(assigned(world)).toEqual(['bot-a', 'bot-b', 'bot-c'])
    expect(memberIds(world)).toEqual(['bot-a', 'bot-b', 'bot-c'])
  })

  it('keeps a Settings tick made before the room add, while the room has not followed it yet', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    const revision = roomNow(world).revision
    setBotProject(world.forkStore, boundary.catalog as never, OWNER, {
      botId: 'bot-c',
      projectId: APP,
      assigned: true
    })
    const updated = await forkProjectRoomUpdate(
      world.call(OWNER_CALL),
      pick(world, ['bot-b'], {}, revision)
    )
    expect(assigned(world)).toEqual(['bot-a', 'bot-c', 'bot-b'])
    expect(updated?.members.map((member) => member.botId).sort()).toEqual([
      'bot-a',
      'bot-b',
      'bot-c'
    ])
  })

  it('refuses a rename made over another rename instead of overwriting it', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    const seen = roomNow(world)
    await world.groups.update({
      groupId: seen.id,
      revision: seen.revision,
      name: 'Renamed elsewhere'
    })

    await expect(
      forkProjectRoomUpdate(world.call(OWNER_CALL), {
        groupId: seen.id,
        revision: seen.revision,
        name: 'My name',
        botIds: ['bot-a', 'bot-b']
      } as never)
    ).rejects.toBeInstanceOf(BotFailureError)
    expect(roomNow(world).name).toBe('Renamed elsewhere')
    expect(assigned(world)).toEqual(['bot-a'])
  })

  it('renames and adds together, and a repeat of the same add changes nothing', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    const updated = await forkProjectRoomUpdate(
      world.call(OWNER_CALL),
      pick(world, ['bot-b'], { name: 'Crew room' })
    )
    expect(updated?.name).toBe('Crew room')
    expect(memberIds(world)).toEqual(['bot-a', 'bot-b'])
    const revision = roomNow(world).revision

    await forkProjectRoomUpdate(world.call(OWNER_CALL), pick(world, ['bot-b']))
    expect(roomNow(world).revision).toBe(revision)
    expect(assigned(world)).toEqual(['bot-a', 'bot-b'])
  })

  it('says the room was renamed when saving the bots fails, and a retry finishes without losing either', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    const flush = vi.spyOn(world.forkStore, 'flush').mockRejectedValueOnce(new Error('disk full'))
    const failure = await forkProjectRoomUpdate(
      world.call(OWNER_CALL),
      pick(world, ['bot-b'], { name: 'Crew room' })
    ).catch((error: unknown) => error as Error)
    expect(failure).toBeInstanceOf(Error)
    expect((failure as Error).message).toMatch(
      /^The room was renamed to “Crew room”, but the bots could not be saved/
    )
    expect((failure as Error).message).toContain('disk full')
    expect(roomNow(world).name).toBe('Crew room')
    flush.mockRestore()

    // The retry is made from the room as it is now: its new revision, and the name already theirs.
    await forkProjectRoomUpdate(
      world.call(OWNER_CALL),
      pick(world, ['bot-b'], { name: 'Crew room' })
    )
    expect(memberIds(world)).toEqual(['bot-a', 'bot-b'])
    const restarted = await reopen(world)
    expect(assigned(restarted)).toEqual(['bot-a', 'bot-b'])
    expect(memberIds(restarted)).toEqual(['bot-a', 'bot-b'])
  })

  it('does not report success when the room cannot follow, keeps the saved assignment, and a retry completes once', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    const revision = roomNow(world).revision
    boundary.failStart.add('bot-b')

    const failure = await forkProjectRoomUpdate(
      world.call(OWNER_CALL),
      pick(world, ['bot-b'])
    ).catch((error: unknown) => error as Error)
    expect((failure as Error).message).toMatch(/in the project but the room could not be updated/)
    expect((failure as Error).message).toContain('would not start')
    // The assignment is on disk; the room is untouched.
    const again = await reopen(world)
    expect(assigned(again)).toEqual(['bot-a', 'bot-b'])
    expect(memberIds(again)).toEqual(['bot-a'])
    expect(roomNow(again).revision).toBe(revision)

    boundary.failStart.clear()
    const writes = vi.spyOn(again.forkStore, 'write')
    const updated = await forkProjectRoomUpdate(again.call(OWNER_CALL), pick(again, ['bot-b']))
    expect(updated?.members.map((member) => member.botId)).toEqual(['bot-a', 'bot-b'])
    expect(updated?.revision).toBe(revision + 1)
    expect(writes.mock.calls.filter(([kind]) => kind === 'project-bots')).toHaveLength(0)
  })

  it('does not wait on another project whose room is stuck', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    let release = (): void => undefined
    boundary.held.set(
      'bot-d',
      new Promise<void>((resolve) => {
        release = resolve
      })
    )
    setProjectBots(world.forkStore, boundary.catalog as never, OWNER, {
      projectId: OTHER,
      botIds: ['bot-d']
    })
    const stuck = syncProjectRoomNow(world.groups, OTHER)

    const updated = await forkProjectRoomUpdate(world.call(OWNER_CALL), pick(world, ['bot-b']))
    expect(updated?.members.map((member) => member.botId)).toEqual(['bot-a', 'bot-b'])

    release()
    await stuck
  })

  it('refuses what would remove a bot, change who answers, or add a bot from another computer', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a', 'bot-b'])
    const group = roomNow(world)
    const ask = (extra: Record<string, unknown>) =>
      forkProjectRoomUpdate(world.call(OWNER_CALL), {
        groupId: group.id,
        revision: group.revision,
        ...extra
      } as never)

    await expect(ask({ botIds: ['bot-a'] })).rejects.toThrow(PROJECT_ROOM_FOLLOWS_SETTINGS)
    await expect(ask({ replyMode: { kind: 'all' } })).rejects.toThrow(PROJECT_ROOM_FOLLOWS_SETTINGS)
    await expect(
      ask({ botIds: ['bot-a', 'bot-b'], remoteBots: [{ environmentId: 'env', botId: 'bot-z' }] })
    ).rejects.toThrow(PROJECT_ROOM_OTHER_COMPUTER)
    expect(assigned(world)).toEqual(['bot-a', 'bot-b'])
    expect(roomNow(world).revision).toBe(group.revision)
  })

  it('refuses a caller that is not the owner and changes nothing, rename included', async () => {
    const world = await newWorld()
    await settle(world, APP, ['bot-a'])
    const revision = roomNow(world).revision
    await expect(
      forkProjectRoomUpdate(world.call(BOT_CALL), pick(world, ['bot-b'], { name: 'Sneaky' }))
    ).rejects.toThrow(FORK_OWNER_ONLY)
    expect(roomNow(world).name).toBe('app room')
    expect(roomNow(world).revision).toBe(revision)
    expect(assigned(world)).toEqual(['bot-a'])
  })

  it('refuses a pick past the 32-bot limit before anything changes, rename included', async () => {
    const world = await newWorld()
    await settle(world, APP, botIds.slice(0, MAX_PROJECT_BOTS - 1))
    const revision = roomNow(world).revision
    const [first, second] = botIds.slice(MAX_PROJECT_BOTS - 1)

    await expect(
      forkProjectRoomUpdate(world.call(OWNER_CALL), pick(world, [first, second], { name: 'Big' }))
    ).rejects.toThrow(/project_bots_full/)
    expect(roomNow(world).name).toBe('app room')
    expect(roomNow(world).revision).toBe(revision)
    expect(assigned(world)).toHaveLength(MAX_PROJECT_BOTS - 1)

    await forkProjectRoomUpdate(world.call(OWNER_CALL), pick(world, [first]))
    expect(assigned(world)).toHaveLength(MAX_PROJECT_BOTS)
  })
})

describe('add-only helpers', () => {
  it('addProjectBots adds to what the host holds and writes nothing when all are assigned', async () => {
    const world = await newWorld()
    setProjectBots(world.forkStore, boundary.catalog as never, OWNER, {
      projectId: APP,
      botIds: ['bot-a']
    })
    const writes = vi.spyOn(world.forkStore, 'write')
    expect(
      addProjectBots(world.forkStore, boundary.catalog as never, OWNER, {
        projectId: APP,
        botIds: ['bot-a', 'bot-b']
      })
    ).toEqual(['bot-b'])
    expect(assigned(world)).toEqual(['bot-a', 'bot-b'])
    writes.mockClear()
    expect(
      addProjectBots(world.forkStore, boundary.catalog as never, OWNER, {
        projectId: APP,
        botIds: ['bot-a', 'bot-b']
      })
    ).toEqual([])
    expect(writes).not.toHaveBeenCalled()
  })

  it('projectRoomPick counts only new picks and reports the limit', () => {
    expect(projectRoomPick(['a'], ['a', 'b', 'c'], 3)).toEqual({ added: ['b', 'c'], full: true })
    expect(projectRoomPick(['a'], ['a', 'b'], 3)).toEqual({ added: ['b'], full: false })
    expect(projectRoomPick(['a', 'b'], ['a'], 3).added).toEqual([])
  })
})
