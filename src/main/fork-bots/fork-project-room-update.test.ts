// Adding bots from a project room's member picker adds them to the project; nothing else about the room
// changes there.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BotGroup } from '../../shared/bots/bot-group'
import type { Project, ProjectHostSetup } from '../../shared/project/project-types'
import { ForkStore } from '../fork-store/fork-store'
import { FORK_OWNER_ONLY } from './fork-owner-only'
import { readAssignedBots, setProjectBots, type ForkBotsHost } from './fork-project-bots'
import { writeProjectRoom } from './fork-project-rooms'
import { PROJECT_ROOM_FOLLOWS_SETTINGS } from './fork-project-room-guard'

const PROJECT_ID = 'github:acme/app'
const project: Project = {
  id: PROJECT_ID,
  displayName: 'app',
  badgeColor: '',
  sourceRepoIds: ['repo-1'],
  createdAt: 1,
  updatedAt: 1
}
const setup: ProjectHostSetup = {
  id: 'setup-1',
  projectId: PROJECT_ID,
  hostId: 'local',
  repoId: 'repo-1',
  path: '/work/app',
  displayName: 'app',
  setupState: 'ready',
  setupMethod: 'legacy-repo',
  createdAt: 1,
  updatedAt: 1
}
const host: ForkBotsHost = {
  getProjects: () => [project],
  getProjectHostSetups: () => [setup],
  getBots: () => ['a', 'b', 'c'].map((id) => ({ id: `bot-${id}` }))
}

const harness = vi.hoisted(() => ({
  group: null as unknown,
  update: vi.fn(),
  syncRoom: null as null | (() => void),
  store: null as unknown
}))

vi.mock('../bots/bot-group-runtime', () => ({
  runtimeBotGroups: () => ({
    store: { get: () => harness.group },
    update: harness.update
  })
}))
vi.mock('./fork-handover', () => ({
  forkSettingsIfReady: () => ({ store: harness.store, catalog: host })
}))
vi.mock('./fork-project-room-sync', () => ({
  settleProjectRooms: async () => harness.syncRoom?.()
}))

const { forkProjectRoomUpdate } = await import('./fork-project-room-update')

const OWNER = { caller: { kind: 'desktop' } } as never
const BOT = { caller: { kind: 'local-cli' } } as never

function roomOf(botIds: string[], name = 'app room'): BotGroup {
  return {
    id: 'room-1',
    name,
    revision: 3,
    members: botIds.map((botId) => ({ botId })),
    replyMode: { kind: 'bot', botId: botIds[0] }
  } as unknown as BotGroup
}

function update(extra: Record<string, unknown> = {}) {
  return { groupId: 'room-1', revision: 3, ...extra } as never
}

let store: ForkStore
beforeEach(() => {
  store = ForkStore.inMemory()
  harness.store = store
  harness.update.mockReset()
  setProjectBots(store, host, { kind: 'owner' }, { projectId: PROJECT_ID, botIds: ['bot-a'] })
  writeProjectRoom(store, { projectId: PROJECT_ID, groupId: 'room-1' })
  harness.group = roomOf(['bot-a'])
  // The room catches up to the project's bots, as the room sync does.
  harness.syncRoom = () => {
    harness.group = roomOf(readAssignedBots(store, host, PROJECT_ID))
  }
})

describe('project room member picker', () => {
  it('leaves a group that is not a project room to the usual update', async () => {
    store.delete('project-room', PROJECT_ID)
    expect(await forkProjectRoomUpdate(OWNER, update({ botIds: ['bot-a', 'bot-b'] }))).toBeNull()
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a'])
  })

  it('adds the picked bots to the project and returns the caught-up room', async () => {
    const group = await forkProjectRoomUpdate(
      OWNER,
      update({ botIds: ['bot-a', 'bot-b', 'bot-c'] })
    )
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a', 'bot-b', 'bot-c'])
    expect(group?.members.map((member) => member.botId)).toEqual(['bot-a', 'bot-b', 'bot-c'])
    expect(harness.update).not.toHaveBeenCalled()
  })

  it('treats a repeated add as no change', async () => {
    await forkProjectRoomUpdate(OWNER, update({ botIds: ['bot-a', 'bot-b'] }))
    const again = await forkProjectRoomUpdate(
      OWNER,
      update({ botIds: ['bot-a', 'bot-b'], revision: 3 })
    )
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a', 'bot-b'])
    expect(again?.members).toHaveLength(2)
  })

  it('adds nothing when a pick is refused, mixed with valid ones', async () => {
    await expect(
      forkProjectRoomUpdate(OWNER, update({ botIds: ['bot-a', 'bot-b', 'bot-gone'] }))
    ).rejects.toThrow('bot_not_on_this_computer')
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a'])
  })

  it('refuses bots on other computers without adding the local ones', async () => {
    await expect(
      forkProjectRoomUpdate(
        OWNER,
        update({
          botIds: ['bot-a', 'bot-b'],
          remoteBots: [{ hostId: 'ssh:x', botId: 'remote-1' }]
        })
      )
    ).rejects.toThrow('Nothing was added')
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a'])
  })

  it('keeps the owner-only rule on the project', async () => {
    await expect(
      forkProjectRoomUpdate(BOT, update({ botIds: ['bot-a', 'bot-b'] }))
    ).rejects.toThrow(FORK_OWNER_ONLY)
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a'])
  })

  it('still refuses removing a bot or changing who answers', async () => {
    harness.group = roomOf(['bot-a', 'bot-b'])
    await expect(forkProjectRoomUpdate(OWNER, update({ botIds: ['bot-a'] }))).rejects.toThrow(
      PROJECT_ROOM_FOLLOWS_SETTINGS
    )
    await expect(
      forkProjectRoomUpdate(OWNER, update({ replyMode: { kind: 'all' } }))
    ).rejects.toThrow(PROJECT_ROOM_FOLLOWS_SETTINGS)
  })

  it('refuses a stale picker', async () => {
    await expect(
      forkProjectRoomUpdate(OWNER, update({ botIds: ['bot-a', 'bot-b'], revision: 2 }))
    ).rejects.toThrow()
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a'])
  })

  it('says so when the room has not caught up', async () => {
    harness.syncRoom = null
    await expect(
      forkProjectRoomUpdate(OWNER, update({ botIds: ['bot-a', 'bot-b'] }))
    ).rejects.toThrow('has not caught up')
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a', 'bot-b'])
  })

  it('renames the room alongside an add', async () => {
    harness.update.mockResolvedValue(roomOf(['bot-a', 'bot-b'], 'Renamed'))
    const group = await forkProjectRoomUpdate(
      OWNER,
      update({ botIds: ['bot-a', 'bot-b'], name: 'Renamed' })
    )
    expect(harness.update).toHaveBeenCalledWith({ groupId: 'room-1', revision: 3, name: 'Renamed' })
    expect(group?.name).toBe('Renamed')
  })
})
