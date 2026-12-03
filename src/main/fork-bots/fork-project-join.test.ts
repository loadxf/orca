// Plan section 15: a bot is added to a project only after a desktop-typed turn naming the project, or
// the owner's approval on its Join card.
import { describe, expect, it } from 'vitest'
import type {
  AgentJournalItemBody,
  AgentJournalMessageItem,
  AgentJournalRenderItem,
  AgentJournalSubmission
} from '../../shared/agent-session/journal/agent-session-journal-types'
import type { ForkFileChatResult } from '../../shared/fork-bots/fork-file-chat-types'
import type { Project, ProjectHostSetup } from '../../shared/project/project-types'
import {
  journalSubmission,
  ORCA_SEND,
  PERSON_SEND
} from '../bots/bot-journal-submission.test-fixture'
import { ForkStore } from '../fork-store/fork-store'
import { runningTurnOf } from './fork-chat-running-turn'
import type { ForkCaller } from './fork-caller'
import { FORK_OWNER_ONLY } from './fork-owner-only'
import { readAssignedBots, type ForkBotsHost } from './fork-project-bots'
import {
  approveProjectJoin,
  finishProjectJoin,
  joinsWithoutApproval,
  PROJECT_JOIN_OFFER_GONE,
  recordProjectJoinFiled,
  recordProjectJoinOffer,
  PROJECT_JOIN_OFFER_TTL_MS
} from './fork-project-join'

const PROJECT_ID = 'github:acme/leoai'

const project: Project = {
  id: PROJECT_ID,
  displayName: 'Leoai',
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
  path: '/work/leoai',
  displayName: 'leoai',
  setupState: 'ready',
  setupMethod: 'legacy-repo',
  createdAt: 1,
  updatedAt: 1
}

const host: ForkBotsHost = {
  getProjects: () => [project],
  getProjectHostSetups: () => [localSetup],
  getBots: () => [{ id: 'bot-a' }]
}

let sequence = 0
const row = (
  itemId: string,
  body: AgentJournalItemBody,
  extra: Partial<AgentJournalRenderItem> = {}
): AgentJournalRenderItem => ({
  itemId,
  revision: 1,
  sequence: ++sequence,
  observedAt: sequence,
  body,
  ...extra
})

const message = (
  text: string,
  fields: Partial<AgentJournalMessageItem> = {}
): AgentJournalMessageItem => ({
  kind: 'message',
  role: 'user',
  blocks: [{ type: 'text', text }],
  ...fields
})

const AT_DESKTOP = { typedBy: { by: 'host' } } satisfies Partial<AgentJournalMessageItem>
const ON_PHONE = {
  typedBy: { by: 'device', deviceId: 'phone-1', own: true }
} satisfies Partial<AgentJournalMessageItem>
const FROM_BOT = {
  from: { kind: 'agent', senders: [], orchestration: null }
} satisfies Partial<AgentJournalMessageItem>

type Sent = Partial<AgentJournalSubmission>

/** The chat's running turn, opened by `opener` (sent as `sent`), after an earlier turn the owner typed. */
function turn(
  opener: AgentJournalMessageItem,
  sent?: Sent,
  steered: AgentJournalMessageItem[] = []
) {
  sequence = 0
  const submissions = [
    journalSubmission({ clientMessageId: 'c0', providerItemId: 'u0', ...PERSON_SEND }),
    ...(sent ? [journalSubmission({ clientMessageId: 'c1', providerItemId: 'u1', ...sent })] : [])
  ]
  const items = [
    row('u0', message('hello', AT_DESKTOP)),
    row('t0', { kind: 'turn', turnId: 'p0', state: 'completed', userItemId: 'u0' }),
    row('u1', opener),
    row('t1', { kind: 'turn', turnId: 'p1', state: 'running', userItemId: 'u1' }),
    ...steered.map((body, index) =>
      row(`s${index}`, body, { turnScope: { kind: 'turn', turnItemId: 't1' } })
    )
  ]
  const running = runningTurnOf(items, submissions, true)
  if (!running) {
    throw new Error('fixture has no running turn')
  }
  return running
}

// Hardcoded: which turns add the bot with no card.
const cases: [string, ReturnType<typeof turn>, boolean][] = [
  [
    'the owner typed it at this computer, naming the project',
    turn(message('This is for leoai.', AT_DESKTOP), PERSON_SEND),
    true
  ],
  [
    'the owner typed it at this computer, naming no project',
    turn(message('Work on the app.', AT_DESKTOP), PERSON_SEND),
    false
  ],
  ['a longer word holding the name', turn(message('See leoaix.', AT_DESKTOP), PERSON_SEND), false],
  [
    'an identifier holding the name',
    turn(message('Set LEOAI_HOME.', AT_DESKTOP), PERSON_SEND),
    false
  ],
  ['typed on the phone', turn(message('This is for Leoai.', ON_PHONE), PERSON_SEND), false],
  ['another bot’s request', turn(message('This is for Leoai.', FROM_BOT)), false],
  ['a Slack message', turn(message('This is for Leoai.', { origin: 'connector' })), false],
  ['an automation’s run', turn(message('This is for Leoai.', { origin: 'automation-run' })), false],
  [
    'a queued message handed over',
    turn(message('This is for Leoai.', AT_DESKTOP), { ...PERSON_SEND, queuedMessageId: 'q1' }),
    false
  ],
  [
    'Orca continuing a cut-short turn',
    turn(message('This is for Leoai.', AT_DESKTOP), ORCA_SEND),
    false
  ],
  [
    'a desktop message steered in beside a Slack one',
    turn(message('This is for Leoai.', AT_DESKTOP), PERSON_SEND, [
      message('and me', { origin: 'connector' })
    ]),
    false
  ]
]

describe('a bot joins a project only on the owner’s word', () => {
  it.each(cases)('%s', (_name, running, joins) => {
    expect(joinsWithoutApproval(running, project, [project])).toBe(joins)
  })

  it('takes the card when another project has the same name, whichever one the bot picked', () => {
    const twin: Project = { ...project, id: 'github:other/leoai', displayName: 'leoai ' }
    const named = turn(message('This is for Leoai.', AT_DESKTOP), PERSON_SEND)
    expect(joinsWithoutApproval(named, project, [project, twin])).toBe(false)
    expect(joinsWithoutApproval(named, twin, [project, twin])).toBe(false)
  })

  it('joins once the owner approves the card, and never on a bot’s approval', () => {
    const store = ForkStore.inMemory()
    const request = { botId: 'bot-a', sessionId: 'chat-1', chatId: 'chat-1', firstOfChat: true }
    const offerId = recordProjectJoinOffer(store, PROJECT_ID, request)
    const bots: ForkCaller[] = [
      { kind: 'bot', botId: 'bot-a', sessionId: 'chat-1', agent: false },
      { kind: 'bot', botId: 'bot-a', sessionId: 'worker-1', agent: true },
      { kind: 'unknown' }
    ]
    for (const caller of bots) {
      expect(() => approveProjectJoin(store, host, caller, offerId)).toThrow(FORK_OWNER_ONLY)
    }
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual([])

    expect(approveProjectJoin(store, host, { kind: 'owner' }, offerId)).toEqual({
      ...request,
      projectId: PROJECT_ID,
      filed: null
    })
    expect(readAssignedBots(store, host, PROJECT_ID)).toEqual(['bot-a'])
    // An approval whose bot was not told yet is approved again, with what it already filed.
    const filed: ForkFileChatResult = {
      outcome: 'filed',
      projectId: PROJECT_ID,
      projectName: 'Leoai',
      chatId: 'chat-1',
      message: 'Filed this chat under Leoai.'
    }
    recordProjectJoinFiled(store, offerId, filed)
    expect(approveProjectJoin(store, host, { kind: 'owner' }, offerId).filed).toEqual(filed)
    // Once the bot is told, the card is spent.
    finishProjectJoin(store, offerId)
    expect(() => approveProjectJoin(store, host, { kind: 'owner' }, offerId)).toThrow(
      PROJECT_JOIN_OFFER_GONE
    )
  })

  it('keeps one request per chat and project, and drops it once it is a week old', () => {
    const store = ForkStore.inMemory()
    const request = { botId: 'bot-a', sessionId: 'chat-1', chatId: 'chat-1', firstOfChat: true }
    const first = recordProjectJoinOffer(store, PROJECT_ID, request, 0)
    expect(recordProjectJoinOffer(store, PROJECT_ID, request, 1000)).toBe(first)
    const later = PROJECT_JOIN_OFFER_TTL_MS + 1
    expect(recordProjectJoinOffer(store, PROJECT_ID, request, later)).not.toBe(first)
    expect(() => approveProjectJoin(store, host, { kind: 'owner' }, first)).toThrow(
      PROJECT_JOIN_OFFER_GONE
    )
  })
})
