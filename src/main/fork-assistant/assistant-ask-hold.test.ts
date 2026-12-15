// Plan 13: an ask-first command called by the assistant does nothing and creates an ask; the same
// ask twice is one; an answer is taken once.
import { describe, expect, it } from 'vitest'
import { mkdtemp, rm, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ForkStore } from '../fork-store/fork-store'
import { setForkCaller, type ForkCaller } from '../fork-bots/fork-caller'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import { askMatchesScope, type AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import { askFirstRule, holdForOwner, holdsForOwner } from './assistant-ask-hold'
import { ASK_FIRST_COMMANDS } from './ask-first-commands'
import {
  ASK_CHECK_OUTCOME,
  claimAsk,
  finishAsk,
  markAskChecked,
  queueAsk,
  readAsks,
  reviewAsks,
  waitingAsks
} from './assistant-ask-store'
import { runApprovedAsk } from './assistant-ask-run'
import { readActivity } from './assistant-activity'

type SendParams = { to: string }

it('keeps a live claim exclusive and persists a check-first outcome after reopening its store', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'orca-approval-restart-'))
  const file = join(directory, 'fork.json')
  const makeAsk = (sessionId: string) => ({
    method: 'test.send',
    kind: 'send-outside',
    summary: 'Send a test',
    params: { to: 'Dispatch' },
    chatSessionId: sessionId,
    origin: { hostId: 'local' as const, botId: 'bot-a', sessionId }
  })
  try {
    const store = await ForkStore.load(file)
    const first = queueAsk(makeAsk('chat-a'), store).ask
    const duplicate = queueAsk(makeAsk('chat-b'), store).ask
    expect(claimAsk(first.id, 'approve', store)?.status).toBe('running')
    await store.flush()
    expect(
      reviewAsks(store).find(({ id }) => id === duplicate.id)?.decisionUnavailable
    ).toBeTruthy()
    const farFuture = first.createdAt + 30 * 86_400_000
    expect(queueAsk(makeAsk('chat-a'), store, farFuture).repeat).toBe('running')
    expect(claimAsk(duplicate.id, 'approve', store)).toBeNull()

    const reopened = await ForkStore.load(file)
    expect(queueAsk(makeAsk('chat-a'), reopened).repeat).toBe('interrupted')
    expect(reviewAsks(reopened)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: first.id,
          status: 'interrupted',
          decisionUnavailable: ASK_CHECK_OUTCOME
        }),
        expect.objectContaining({
          id: duplicate.id,
          status: 'waiting',
          decisionUnavailable: ASK_CHECK_OUTCOME
        })
      ])
    )
    expect(claimAsk(duplicate.id, 'approve', reopened)).toBeNull()
    await reopened.flush()
    expect(readAsks(await ForkStore.load(file)).find(({ id }) => id === first.id)?.outcome).toBe(
      ASK_CHECK_OUTCOME
    )
    expect(markAskChecked(first.id, first.fingerprint, () => true, reopened)).toBe(true)
    await reopened.flush()
    const checked = await ForkStore.load(file)
    expect(Object.fromEntries(readAsks(checked).map(({ id, status }) => [id, status]))).toEqual({
      [first.id]: 'checked',
      [duplicate.id]: 'stale'
    })
    expect(claimAsk(duplicate.id, 'approve', checked)).toBeNull()
    const fresh = queueAsk(makeAsk('chat-b'), checked)
    expect(fresh).toMatchObject({ repeat: null, ask: { status: 'waiting' } })
    expect(fresh.ask.id).not.toBe(duplicate.id)
    await checked.flush()
  } finally {
    await rm(file, { force: true })
    await rmdir(directory)
  }
})

it('remembers only the declined draft body and keeps later versions exclusive at the destination', () => {
  const store = ForkStore.inMemory()
  const add = (text: string, sequence: number) =>
    queueAsk(
      {
        method: 'assistant.outsideReply',
        kind: 'send-outside',
        summary: 'Reply to dispatch',
        params: { text },
        chatSessionId: 'chat-a',
        origin: { hostId: 'local', botId: 'bot-a', sessionId: 'chat-a' },
        draftTurn: { epoch: 'e', sequence, turnId: `t-${sequence}`, destinationKey: 'msg_dispatch' }
      },
      store
    )
  const old = add('Pickup at noon.', 10).ask
  expect(claimAsk(old.id, 'decline', store)?.status).toBe('declined')
  expect(add('Pickup at noon.', 11)).toMatchObject({ ask: { id: old.id }, repeat: 'declined' })
  const next = add('Pickup at 1 PM.', 12).ask
  expect(next.id).not.toBe(old.id)
  expect(next.fingerprint).not.toBe(old.fingerprint)
  expect(claimAsk(next.id, 'approve', store)?.params).toEqual({ text: 'Pickup at 1 PM.' })
  expect(add('Pickup at 2 PM.', 13)).toMatchObject({ ask: { id: next.id }, repeat: 'running' })
})

let targetNow = 'v1'
holdsForOwner('test.send', {
  summary: () => 'Send a test',
  snapshot: async () => targetNow,
  recheck: async (ask) => (ask.snapshot === targetNow ? null : 'the draft changed.')
})

function context(caller: ForkCaller | 'window') {
  const value = { caller: caller === 'window' ? DESKTOP_RPC_CALLER : LOCAL_CLI_RPC_CALLER }
  if (caller !== 'window') {
    setForkCaller(value, caller)
  }
  return value
}

const assistant: ForkCaller = { kind: 'bot', botId: 'assistant', sessionId: 'chat', agent: false }
const other: ForkCaller = { kind: 'bot', botId: 'builder', sessionId: 'b', agent: false }

async function call(
  store: ForkStore,
  who: ForkCaller | 'window',
  method = 'test.send',
  params: SendParams = { to: 'dana' }
) {
  const announced: AssistantAsk[] = []
  const held = await holdForOwner(
    { method, params: { ...params, botToken: 'secret' } },
    context(who),
    (ask) => announced.push(ask),
    'assistant',
    (input) => queueAsk(input, store)
  )
  // Only asks here: nothing is switched to "always allow" in these tests.
  return { held: held && 'heldForOwner' in held ? held : null, announced }
}

const call_ = (store: ForkStore, params?: SendParams) => call(store, assistant, 'test.send', params)

describe('asking first', () => {
  it('holds the assistant’s call, stores a copy without its token, and says so once', async () => {
    const store = ForkStore.inMemory()
    const first = await call(store, assistant)
    expect(first.held?.heldForOwner.message).toContain('queued it as')
    expect(first.announced).toHaveLength(1)
    const [ask] = waitingAsks(store)
    expect(ask?.params).toEqual({ to: 'dana' })
    const again = await call(store, assistant)
    expect(again.held?.heldForOwner.askId).toBe(ask?.id)
    expect(again.announced).toHaveLength(0)
  })

  it('lets the owner, other bots and commands not switched on run as before', async () => {
    const store = ForkStore.inMemory()
    expect((await call(store, 'window')).held).toBeNull()
    expect((await call(store, other)).held).toBeNull()
    expect((await call(store, assistant, 'test.read')).held).toBeNull()
    expect(waitingAsks(store)).toEqual([])
  })

  it('takes an answer once, and remembers a decline for a day', async () => {
    const store = ForkStore.inMemory()
    const { held } = await call(store, assistant)
    const id = held!.heldForOwner.askId
    expect(claimAsk(id, 'decline', store)?.status).toBe('declined')
    expect(claimAsk(id, 'approve', store)).toBeNull()
    const after = await call(store, assistant)
    expect(after.held?.heldForOwner.message).toContain('declined')
  })

  it('keeps equal requests in each own scope and only claims one effect', () => {
    const store = ForkStore.inMemory()
    const add = (botId: string, sessionId: string, to = 'Dana') =>
      queueAsk(
        {
          method: 'test.send',
          kind: 'send-outside',
          summary: 'Send a test',
          params: { to },
          chatSessionId: sessionId,
          origin: { hostId: 'local', botId, sessionId }
        },
        store
      ).ask
    const visible = (botId: string, sessionId: string) =>
      waitingAsks(store)
        .filter((ask) => askMatchesScope(ask, { botId, sessionId }, null, null))
        .map((ask) => ask.id)
    const first = add('assistant', 'chat-a')
    const second = add('assistant', 'chat-b')
    const third = add('builder', 'chat-c')
    expect(visible('assistant', 'chat-a')).toEqual([first.id])
    expect(visible('assistant', 'chat-b')).toEqual([second.id])
    expect(visible('builder', 'chat-c')).toEqual([third.id])
    expect(add('assistant', 'chat-b').id).toBe(second.id)
    expect(claimAsk(second.id, 'approve', store)?.id).toBe(second.id)
    expect(claimAsk(first.id, 'approve', store)).toBeNull()
    expect(claimAsk(third.id, 'decline', store)?.status).toBe('declined')
    finishAsk(second.id, 'done', 'Sent', store)
    expect(waitingAsks(store)).toEqual([])
    const fourth = add('assistant', 'chat-a', 'Pat')
    const fifth = add('builder', 'chat-c', 'Pat')
    expect(claimAsk(fourth.id, 'decline', store)?.id).toBe(fourth.id)
    expect(claimAsk(fifth.id, 'approve', store)).toBeNull()
    expect(add('builder', 'chat-d', 'Pat').status).toBe('declined')
  })

  it('runs an approved ask once as stored, and not at all when its target changed', async () => {
    const store = ForkStore.inMemory()
    const calls: unknown[] = []
    const run = async (_method: string, params: unknown) => {
      calls.push(params)
      return { ok: true as const }
    }
    targetNow = 'v1'
    const first = (await call_(store)).held!.heldForOwner.askId
    const claimed = claimAsk(first, 'approve', store)!
    expect(await runApprovedAsk(claimed, run, store)).toContain('Orca did it')
    expect(calls).toEqual([{ to: 'dana' }])
    expect(claimAsk(first, 'approve', store)).toBeNull()
    targetNow = 'v1'
    const second = (await call_(store, { to: 'lee' })).held!.heldForOwner.askId
    targetNow = 'v2'
    expect(await runApprovedAsk(claimAsk(second, 'approve', store)!, run, store)).toContain(
      'the draft changed.'
    )
    expect(calls).toHaveLength(1)
    expect(readAsks(store).find((ask) => ask.id === second)?.status).toBe('failed')
  })
})

describe('the kinds switched on', () => {
  it('holds Slack sends and pull request merges, and leaves reads alone', async () => {
    const store = ForkStore.inMemory()
    const held = async (method: string, params: Record<string, unknown>) =>
      holdForOwner(
        { method, params },
        context(assistant),
        () => {},
        'assistant',
        (input) => queueAsk(input, store)
      )
    expect(
      await held('connector.act', { verb: 'post', ref: '#ops', args: { text: 'hi' } })
    ).not.toBeNull()
    expect(await held('connector.act', { verb: 'find', args: {} })).toBeNull()
    expect(await held('github.mergePR', { number: 1 })).not.toBeNull()
    expect(await held('linear.issueSetState', { id: 'ENG-1', state: 'Done' })).not.toBeNull()
    expect(await held('github.listPRs', {})).toBeNull()
  })
})

describe('changing another bot asks; changing itself does not', () => {
  it('holds a soul or skill for another bot and a schedule that runs one', async () => {
    const store = ForkStore.inMemory()
    const held = async (method: string, params: Record<string, unknown>) =>
      holdForOwner(
        { method, params },
        context(assistant),
        () => {},
        'assistant',
        (input) => queueAsk(input, store)
      )
    expect(
      await held('bots.fork.proposeSkill', { botId: 'builder', skill: 'x', content: 'y' })
    ).not.toBeNull()
    expect(await held('bots.create', { name: 'New' })).not.toBeNull()
    expect(await held('automation.create', { bot: { botId: 'builder' } })).not.toBeNull()
  })
})

describe('what a bot can reach asks, the assistant’s own included', () => {
  it('holds tools, connectors and account changes', async () => {
    const store = ForkStore.inMemory()
    const held = async (method: string, params: Record<string, unknown>) =>
      holdForOwner(
        { method, params },
        context(assistant),
        () => {},
        'assistant',
        (input) => queueAsk(input, store)
      )
    expect(await held('bots.tools.add', { botId: 'assistant', url: 'https://x' })).not.toBeNull()
    expect(await held('mcpServers.add', { name: 'x' })).not.toBeNull()
    expect(await held('accounts.add', { agent: 'codex' })).not.toBeNull()
    expect(await held('accounts.list', {})).toBeNull()
  })
})

describe('deleting and project settings ask first', () => {
  it('holds a delete, a calendar delete and a project change', async () => {
    const store = ForkStore.inMemory()
    const held = async (method: string, params: Record<string, unknown>) =>
      holdForOwner(
        { method, params },
        context(assistant),
        () => {},
        'assistant',
        (input) => queueAsk(input, store)
      )
    expect(await held('google.calendar.delete', { ref: 'e1' })).not.toBeNull()
    expect(await held('skills.delete', { id: 's' })).not.toBeNull()
    expect(await held('bots.fork.setProjectLeader', { projectId: 'p', botId: 'b' })).not.toBeNull()
    expect(
      await held('files.delete', { worktree: 'id:folder:elsewhere', path: 'x' })
    ).not.toBeNull()
  })
})

describe('every kind is on', () => {
  it('has a rule for every command on the ask-first list', () => {
    expect(Object.keys(ASK_FIRST_COMMANDS).filter((method) => !askFirstRule(method))).toEqual([])
  })
})

describe('the activity list', () => {
  it('lists each ask and its answer, newest first', async () => {
    const store = ForkStore.inMemory()
    const { held } = await call(store, assistant)
    claimAsk(held!.heldForOwner.askId, 'decline', store)
    const lines = readActivity(store).map((entry) => entry.line)
    expect(lines[0]).toContain('You declined')
    expect(lines[1]).toContain('Asked you first')
  })
})
