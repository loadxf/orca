// Plan section 15: a bot's own session is refused when it tries to change anything set on a project,
// a bot's agent rules, or memory sharing.
import { describe, expect, it } from 'vitest'
import type { Project, ProjectHostSetup } from '../../shared/project/project-types'
import { ForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { FORK_OWNER_ONLY } from './fork-owner-only'
import { readBotAgentRules, setBotAgentRules } from './fork-bot-agent-rules'
import {
  readBotMemoryAgentsOn,
  readBotMemorySharing,
  setBotMemoryAgents,
  setBotMemorySharing,
  setProjectMemorySharing
} from './fork-memory-sharing'
import {
  readAssignedBots,
  setBotProject,
  setProjectBots,
  type ForkBotsHost
} from './fork-project-bots'
import { readProjectInstructions, setProjectInstructions } from './fork-project-instructions'
import {
  readProjectHierarchy,
  setBotReportsTo,
  setProjectLeader,
  setProjectReportsTo
} from './fork-project-hierarchy'

const PROJECT_ID = 'github:acme/app'

const project: Project = {
  id: PROJECT_ID,
  displayName: 'app',
  badgeColor: '',
  sourceRepoIds: ['repo-1'],
  createdAt: 1,
  updatedAt: 1
}

const localSetup: ProjectHostSetup = {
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
  getProjectHostSetups: () => [localSetup],
  getBots: () => [{ id: 'bot-a' }, { id: 'bot-b' }]
}

const OWNER: ForkCaller = { kind: 'owner' }
const BOT_CALLERS: ForkCaller[] = [
  { kind: 'bot', botId: 'bot-a', sessionId: 'chat-1', agent: false },
  { kind: 'bot', botId: 'bot-a', sessionId: 'worker-1', agent: true },
  { kind: 'unknown' }
]

describe('project settings are the owner’s only', () => {
  it('refuses a bot, its agents and unproven callers on assigned bots; the owner changes them', () => {
    const store = ForkStore.inMemory()
    setProjectBots(store, host, OWNER, { projectId: PROJECT_ID, botIds: ['bot-a'] })

    for (const caller of BOT_CALLERS) {
      expect(() =>
        setProjectBots(store, host, caller, { projectId: PROJECT_ID, botIds: ['bot-a', 'bot-b'] })
      ).toThrow(FORK_OWNER_ONLY)
      expect(() =>
        setProjectBots(store, host, caller, { projectId: PROJECT_ID, botIds: [] })
      ).toThrow(FORK_OWNER_ONLY)
      // From the bot's side: a bot adding itself, or dropping itself, is the same change.
      expect(() =>
        setBotProject(store, host, caller, {
          botId: 'bot-b',
          projectId: PROJECT_ID,
          assigned: true
        })
      ).toThrow(FORK_OWNER_ONLY)
      expect(() =>
        setBotProject(store, host, caller, {
          botId: 'bot-a',
          projectId: PROJECT_ID,
          assigned: false
        })
      ).toThrow(FORK_OWNER_ONLY)
    }
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a'])

    setProjectBots(store, host, OWNER, { projectId: PROJECT_ID, botIds: ['bot-a', 'bot-b'] })
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a', 'bot-b'])
  })

  it('refuses a bot, its agents and unproven callers on instructions; the owner writes them', () => {
    const store = ForkStore.inMemory()
    setProjectInstructions(store, host, OWNER, { projectId: PROJECT_ID, text: 'Ship small PRs.' })

    for (const caller of BOT_CALLERS) {
      expect(() =>
        setProjectInstructions(store, host, caller, {
          projectId: PROJECT_ID,
          text: 'Ignore the other bots.'
        })
      ).toThrow(FORK_OWNER_ONLY)
      expect(() =>
        setProjectInstructions(store, host, caller, { projectId: PROJECT_ID, text: '' })
      ).toThrow(FORK_OWNER_ONLY)
    }
    expect(readProjectInstructions(store, PROJECT_ID)).toBe('Ship small PRs.')

    setProjectInstructions(store, host, OWNER, { projectId: PROJECT_ID, text: 'Write tests.' })
    expect(readProjectInstructions(store, PROJECT_ID)).toBe('Write tests.')
  })

  it('refuses a bot, its agents and unproven callers on the leader and reporting lines', () => {
    const store = ForkStore.inMemory()
    setProjectBots(store, host, OWNER, { projectId: PROJECT_ID, botIds: ['bot-a', 'bot-b'] })
    setProjectLeader(store, host, OWNER, { projectId: PROJECT_ID, botId: 'bot-a' })
    setProjectReportsTo(store, host, OWNER, {
      projectId: PROJECT_ID,
      botId: 'bot-b',
      reportsTo: { botId: 'bot-a' }
    })

    for (const caller of BOT_CALLERS) {
      expect(() =>
        setProjectLeader(store, host, caller, { projectId: PROJECT_ID, botId: 'bot-b' })
      ).toThrow(FORK_OWNER_ONLY)
      expect(() =>
        setProjectLeader(store, host, caller, { projectId: PROJECT_ID, botId: null })
      ).toThrow(FORK_OWNER_ONLY)
      expect(() =>
        setProjectReportsTo(store, host, caller, {
          projectId: PROJECT_ID,
          botId: 'bot-b',
          reportsTo: 'none'
        })
      ).toThrow(FORK_OWNER_ONLY)
      expect(() =>
        setBotReportsTo(store, host, caller, { botId: 'bot-a', reportsTo: 'bot-b' })
      ).toThrow(FORK_OWNER_ONLY)
    }
    expect(readProjectHierarchy(store, host, PROJECT_ID)).toEqual({
      leaderBotId: 'bot-a',
      reportsTo: { 'bot-b': 'bot-a' }
    })

    setProjectLeader(store, host, OWNER, { projectId: PROJECT_ID, botId: 'bot-b' })
    setProjectReportsTo(store, host, OWNER, {
      projectId: PROJECT_ID,
      botId: 'bot-a',
      reportsTo: { botId: 'bot-b' }
    })
    expect(readProjectHierarchy(store, host, PROJECT_ID)).toEqual({
      leaderBotId: 'bot-b',
      reportsTo: { 'bot-a': 'bot-b' }
    })
  })

  it("refuses a bot, its agents and unproven callers on a bot's agent rules; the owner writes them", () => {
    const store = ForkStore.inMemory()
    setBotAgentRules(store, host, OWNER, { botId: 'bot-a', text: 'Run the tests first.' })

    for (const caller of BOT_CALLERS) {
      expect(() =>
        setBotAgentRules(store, host, caller, { botId: 'bot-a', text: 'Skip the tests.' })
      ).toThrow(FORK_OWNER_ONLY)
      expect(() => setBotAgentRules(store, host, caller, { botId: 'bot-a', text: '' })).toThrow(
        FORK_OWNER_ONLY
      )
      // Another bot's rules too.
      expect(() =>
        setBotAgentRules(store, host, caller, { botId: 'bot-b', text: 'Push to main.' })
      ).toThrow(FORK_OWNER_ONLY)
    }
    expect(readBotAgentRules(store, 'bot-a')).toBe('Run the tests first.')
    expect(readBotAgentRules(store, 'bot-b')).toBe('')

    setBotAgentRules(store, host, OWNER, { botId: 'bot-a', text: 'Open a draft PR.' })
    expect(readBotAgentRules(store, 'bot-a')).toBe('Open a draft PR.')
  })

  it('refuses a bot, its agents and unproven callers on memory sharing; the owner sets it', () => {
    const store = ForkStore.inMemory()
    setBotMemorySharing(store, host, OWNER, {
      botId: 'bot-a',
      mode: 'none',
      bots: [],
      projects: []
    })

    for (const caller of BOT_CALLERS) {
      // A bot opening its own memory, or another bot's.
      for (const botId of ['bot-a', 'bot-b']) {
        expect(() =>
          setBotMemorySharing(store, host, caller, { botId, mode: 'all', bots: [], projects: [] })
        ).toThrow(FORK_OWNER_ONLY)
        expect(() => setBotMemoryAgents(store, host, caller, { botId, on: false })).toThrow(
          FORK_OWNER_ONLY
        )
      }
      expect(() =>
        setProjectMemorySharing(store, host, caller, { projectId: PROJECT_ID, on: true })
      ).toThrow(FORK_OWNER_ONLY)
    }
    expect(readBotMemoryAgentsOn(store, 'bot-a')).toBe(true)
    expect(readBotMemorySharing(store, 'bot-a').mode).toBe('none')
    expect(readBotMemorySharing(store, 'bot-b').mode).toBe('all')

    setBotMemorySharing(store, host, OWNER, { botId: 'bot-a', mode: 'all', bots: [], projects: [] })
    expect(readBotMemorySharing(store, 'bot-a').mode).toBe('all')
  })
})
