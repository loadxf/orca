import { createHash, randomUUID } from 'node:crypto'
import { basename, dirname, join } from 'node:path'
import { realpath } from 'node:fs/promises'
import { z } from 'zod'
import type { Bot } from '../../shared/bot-types'
import type { BotSoulView } from '../../shared/bots/bot-soul-view'
import { botRosterFields, soulSpecialty } from '../../shared/bot-roster'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import {
  readRegularFileVersion,
  replaceScopedLocalFile
} from '../filesystem/scoped-atomic-file-replacement'
import { getActiveForkStore, loadedForkStore, type ForkStore } from '../fork-store/fork-store'
import {
  assertBotOwnsHome,
  botHomeFolder,
  botsRootFolder,
  localBotHomeFilesystem
} from './bot-home'

const KIND = 'bots.approvedSoul'
const queues = new Map<string, Promise<void>>()
const initialization = new WeakMap<ForkStore, Promise<void>>()
const uncommittedStartup = new WeakSet<ForkStore>()
const Version = lazyZodSchema(() => z.object({ revision: z.string(), text: z.string().nullable() }))
const State = lazyZodSchema(() =>
  z.object({
    approved: Version.nullable(),
    pending: Version.extend({ identity: z.string().nullable().optional() }).optional()
  })
)

export function soulRequestHash(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex')
}

export async function canonicalBotHome(bot: Bot): Promise<string> {
  const expected = botHomeFolder(bot)
  const [root, home] = await Promise.all([realpath(botsRootFolder()), realpath(expected)])
  if (home !== join(root, basename(expected))) {
    throw new Error('The bot home does not match its registered folder.')
  }
  await assertBotOwnsHome(localBotHomeFilesystem, home, bot.id)
  return home
}

function soulState(store: ForkStore, botId: string) {
  const row = store.read(KIND, botId)
  return row === undefined ? undefined : (State.safeParse(row).data ?? { approved: null })
}

export function approvedSoulRevision(botId: string, store = getActiveForkStore()): string | null {
  return soulState(store, botId)?.approved?.revision ?? null
}

/** Only startup and host-owned creation can take an initial version. Runtime reads never adopt. */
export function establishApprovedBotSouls(
  bots: readonly Bot[],
  store = getActiveForkStore(),
  captureLegacy = true
): Promise<void> {
  const pending = initialization.get(store)
  if (pending) {
    return pending
  }
  const initialize = initializeApprovedSouls(bots, store, captureLegacy).finally(() => {
    initialization.delete(store)
  })
  initialization.set(store, initialize)
  return initialize
}

async function initializeApprovedSouls(
  bots: readonly Bot[],
  store: ForkStore,
  captureLegacy: boolean
): Promise<void> {
  uncommittedStartup.add(store)
  const migrate = store.read(KIND, '@migrated') !== true
  for (const bot of bots) {
    const state = soulState(store, bot.id)
    if ((!state && (!migrate || !captureLegacy)) || (state && !state.pending)) {
      continue
    }
    try {
      const file = await readRegisteredSoul(bot)
      const text = decodeSoul(file)
      const approved = state
        ? state.pending?.identity &&
          file?.identity === state.pending.identity &&
          text === state.pending.text
          ? { revision: state.pending.revision, text }
          : state.approved
        : { revision: randomUUID(), text }
      store.write(KIND, bot.id, { approved })
    } catch {
      // Once the upgrade has tried this bot, disk bytes require an explicit review.
      if (!state) {
        store.write(KIND, bot.id, { approved: null })
      }
      console.warn('[bots] Could not read the registered SOUL file for approval.', {
        botId: bot.id
      })
    }
  }
  if (migrate) {
    store.write(KIND, '@migrated', true)
  }
  await store.flush()
  uncommittedStartup.delete(store)
}

export async function readRegisteredSoul(bot: Bot) {
  return readRegularFileVersion(join(await canonicalBotHome(bot), 'SOUL.md'))
}

function decodeSoul(file: Awaited<ReturnType<typeof readRegisteredSoul>>): string | null {
  const text = file?.bytes.toString('utf8') ?? null
  if (file && !Buffer.from(text ?? '', 'utf8').equals(file.bytes)) {
    throw new Error('SOUL.md is not valid UTF-8.')
  }
  return text
}

export function requireBotSoulStore(): ForkStore {
  const store = getActiveForkStore()
  if (uncommittedStartup.has(store)) {
    throw new Error('The approved SOUL store is unavailable. Retry in Soul settings.')
  }
  return store
}

export async function registerSeededBotSoul(
  botId: string,
  text: string,
  store = requireBotSoulStore()
): Promise<void> {
  if (!soulState(store, botId)) {
    store.write(KIND, botId, { approved: { revision: randomUUID(), text } })
    await store.flush()
  }
}

export function approvedBotSoul(botId: string) {
  const store = loadedForkStore()
  return store && !uncommittedStartup.has(store)
    ? (soulState(store, botId)?.approved ?? null)
    : null
}

export async function readBotSoulView(bot: Bot): Promise<BotSoulView> {
  const store = loadedForkStore()
  const disk = await readRegisteredSoul(bot)
    .then(decodeSoul)
    .then(
      (text) => ({ text, signature: text === null ? null : soulRequestHash(text) }),
      () => null
    )
  return {
    approved: approvedBotSoul(bot.id),
    storeAvailable: !!store && !uncommittedStartup.has(store),
    disk
  }
}

export async function readApprovedBotSoul(botId: string | undefined): Promise<string | null> {
  const approved = botId ? approvedBotSoul(botId) : null
  if (botId && !approved) {
    throw new Error(
      'Approved SOUL is unavailable. Open Bot Settings → Soul to review and approve a version.'
    )
  }
  return approved?.text ?? null
}

export class UnpublishedBotSoulError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : 'Could not validate the SOUL update.', { cause })
  }
}

function requireBotSoulWriteStore(): ForkStore {
  try {
    return requireBotSoulStore()
  } catch (error) {
    throw new UnpublishedBotSoulError(error)
  }
}

export function saveApprovedBotSoul(options: {
  bot: Bot
  home: string
  text: string
  expectedRevision: string | null
  matchesDisk: (bytes: Buffer | null) => boolean
  assertStillRegistered: () => void
}): Promise<boolean> {
  const { bot, home, text, expectedRevision, matchesDisk, assertStillRegistered } = options
  const store = requireBotSoulWriteStore()
  return runKeyedSerializedOperation(queues, bot.id, async () => {
    if (requireBotSoulWriteStore() !== store) {
      throw new UnpublishedBotSoulError(
        new Error('The approved SOUL store changed. Retry in Soul settings.')
      )
    }
    const homeOnDisk = await canonicalBotHome(bot).catch((error: unknown) => {
      throw new UnpublishedBotSoulError(error)
    })
    if (homeOnDisk !== home || approvedSoulRevision(bot.id, store) !== expectedRevision) {
      return false
    }
    const path = join(home, 'SOUL.md')
    const current = await readRegularFileVersion(path).catch((error: unknown) => {
      throw new UnpublishedBotSoulError(error)
    })
    if (!matchesDisk(current?.bytes ?? null)) {
      return false
    }
    const approved = soulState(store, bot.id)?.approved ?? null
    const pending = { revision: randomUUID(), text }
    let published = false
    let written: boolean
    try {
      written = await replaceScopedLocalFile(
        path,
        current,
        text,
        async () => {
          if ((await realpath(dirname(path))) !== home) {
            throw new Error('The approved bot home changed.')
          }
        },
        assertStillRegistered,
        {
          stage: async (identity) => {
            store.write(KIND, bot.id, { approved, pending: { ...pending, identity } })
            await store.flush().catch((error: unknown) => {
              throw new UnpublishedBotSoulError(error)
            })
          },
          published: () => {
            published = true
          }
        }
      )
    } catch (error) {
      if (!published) {
        store.write(KIND, bot.id, { approved })
        await store.flush()
      }
      throw error
    }
    store.write(KIND, bot.id, { approved: written ? pending : approved })
    await store.flush()
    return written
  })
}

export function approvedBotRoster(bots: readonly Bot[]) {
  return bots.map((bot) => ({
    ...botRosterFields(bot),
    specialty: soulSpecialty(approvedBotSoul(bot.id)?.text ?? null)
  }))
}
