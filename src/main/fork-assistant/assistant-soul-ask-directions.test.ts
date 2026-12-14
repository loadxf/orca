// A SOUL.md change the assistant proposes for another bot: held before approval, with the ask id and
// where the owner answers it in the receipt (first and repeated) and in the asking chat; applied once
// on Approve and left alone on Decline. A disposable bot home stands in
// for the real one; nothing here reads or writes a real bot's files.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ForkStore } from '../fork-store/fork-store'
import { setForkCaller, type ForkCaller } from '../fork-bots/fork-caller'
import {
  LOCAL_CLI_RPC_CALLER,
  DESKTOP_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import type { AgentJournalPlainStatusItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { holdForOwner } from './assistant-ask-hold'
import { claimAsk, queueAsk, readAsks } from './assistant-ask-store'
import { runApprovedAsk } from './assistant-ask-run'
import { runtimeAskAnnouncer } from './assistant-ask-announce'
import type * as AssistantActivity from './assistant-activity'

const chatLines: { sessionId: string | undefined; body: AgentJournalPlainStatusItem }[] = []
let botsRoot = ''

vi.mock('../bots/bot-chat-status-line', () => ({
  writeInChat: (sessionId: string | undefined, body: AgentJournalPlainStatusItem) =>
    chatLines.push({ sessionId, body })
}))
vi.mock('../bots/bot-could-not-finish', () => ({
  runtimeBotOwnerNotice: () => ({ notify: () => undefined })
}))
vi.mock('../fork-bots/fork-bots-changed', () => ({ notifyForkBotsChanged: () => undefined }))
vi.mock('./assistant-limits', () => ({ takeMessage: () => true }))
vi.mock('../bots/bot-home', () => ({
  botHomeFolder: (bot: { folder: string }) => join(botsRoot, bot.folder)
}))
vi.mock('./assistant-activity', async (importOriginal) => ({
  ...(await importOriginal<typeof AssistantActivity>()),
  recordActivity: () => undefined
}))

const ASSISTANT = 'willy'
const TARGET = { id: 'librarian', name: 'Librarian', folder: 'librarian' }
const CHAT = 'f815dfe5-asking-chat'
const ORIGINAL = 'Original soul.\n'
// Written out, not imported, so a change to the shipped wording must be a deliberate one.
const HOME_DIRECTIONS = "the assistant's Home in the right sidebar"
const HOME_SECTION = '"Waiting for your OK"'

const { FORK_ASSISTANT_PROPOSE_METHODS } =
  await import('../runtime/rpc/methods/fork-assistant-propose-methods')
const proposeSoul = FORK_ASSISTANT_PROPOSE_METHODS[0]

/** The approved ask runs the real command as the owner, against the disposable bot home. */
async function runAsOwner(method: string, params: unknown) {
  if (method !== 'bots.fork.proposeSoul') {
    return { ok: false as const, message: `unexpected ${method}` }
  }
  const owner = { caller: DESKTOP_RPC_CALLER, runtime: { bots: { list: () => [TARGET] } } }
  return { ok: true as const, result: await proposeSoul.handler(params as never, owner as never) }
}

function holdAsAssistant(store: ForkStore, soul: string) {
  const caller: ForkCaller = { kind: 'bot', botId: ASSISTANT, sessionId: CHAT, agent: false }
  const context = { caller: LOCAL_CLI_RPC_CALLER }
  setForkCaller(context, caller)
  const announce = runtimeAskAnnouncer({} as never)
  return holdForOwner(
    {
      method: 'bots.fork.proposeSoul',
      params: { botId: TARGET.id, soul, reason: 'fixture', callerSessionId: CHAT }
    },
    context,
    announce,
    ASSISTANT,
    (input) => queueAsk(input, store)
  )
}

let soulPath = ''

beforeEach(async () => {
  chatLines.length = 0
  botsRoot = await mkdtemp(join(tmpdir(), 'soul-ask-'))
  await mkdir(join(botsRoot, TARGET.folder))
  soulPath = join(botsRoot, TARGET.folder, 'SOUL.md')
  await writeFile(soulPath, ORIGINAL, 'utf8')
})

afterEach(async () => {
  await rm(botsRoot, { recursive: true, force: true })
})

describe('a SOUL.md proposal for another bot', () => {
  it('is held with the ask id and where to answer it, in the receipt and in the asking chat', async () => {
    const store = ForkStore.inMemory()
    const held = await holdAsAssistant(store, 'New soul.')
    const receipt = held && 'heldForOwner' in held ? held.heldForOwner : null
    expect(receipt?.askId).toMatch(/^ask-/)
    expect(receipt?.message).toContain(receipt!.askId)
    expect(receipt?.message).toContain(HOME_DIRECTIONS)
    expect(receipt?.message).toContain(HOME_SECTION)
    expect(await readFile(soulPath, 'utf8')).toBe(ORIGINAL)

    // The same proposal again is the same ask, and its receipt still says where to answer.
    const again = await holdAsAssistant(store, 'New soul.')
    const repeat = again && 'heldForOwner' in again ? again.heldForOwner : null
    expect(repeat?.askId).toBe(receipt?.askId)
    expect(repeat?.message).toContain(repeat!.askId)
    expect(repeat?.message).toContain(HOME_DIRECTIONS)
    expect(repeat?.message).toContain(HOME_SECTION)

    // Said once in the chat that asked, not again for the repeat.
    expect(chatLines).toHaveLength(1)
    expect(chatLines[0]?.sessionId).toBe(CHAT)
    expect(chatLines[0]?.body.text).toContain(receipt!.askId)
    expect(chatLines[0]?.body.text).toContain(HOME_DIRECTIONS)
    expect(chatLines[0]?.body.text).toContain(HOME_SECTION)
  })

  it('is written once on Approve and never again', async () => {
    const store = ForkStore.inMemory()
    const held = await holdAsAssistant(store, 'New soul.')
    const askId = held && 'heldForOwner' in held ? held.heldForOwner.askId : ''

    const claimed = claimAsk(askId, 'approve', store)!
    expect(await runApprovedAsk(claimed, runAsOwner, store)).toContain('Orca did it')
    expect(await readFile(soulPath, 'utf8')).toBe('New soul.\n')
    expect(readAsks(store).find((ask) => ask.id === askId)?.status).toBe('done')

    await writeFile(soulPath, ORIGINAL, 'utf8')
    expect(claimAsk(askId, 'approve', store)).toBeNull()
    expect(await readFile(soulPath, 'utf8')).toBe(ORIGINAL)
  })

  it('leaves the file untouched on Decline, and cannot be approved afterwards', async () => {
    const store = ForkStore.inMemory()
    const held = await holdAsAssistant(store, 'New soul.')
    const askId = held && 'heldForOwner' in held ? held.heldForOwner.askId : ''

    expect(claimAsk(askId, 'decline', store)?.status).toBe('declined')
    expect(claimAsk(askId, 'approve', store)).toBeNull()
    expect(await readFile(soulPath, 'utf8')).toBe(ORIGINAL)
  })
})
