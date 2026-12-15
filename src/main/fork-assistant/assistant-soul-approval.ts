import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { z } from 'zod'
import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import type { Bot } from '../../shared/bot-types'
import { ForkProposeSoul } from '../../shared/fork-assistant/assistant-propose-params'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import {
  approvedSoulRevision,
  canonicalBotHome,
  saveApprovedBotSoul,
  soulRequestHash
} from '../bots/bot-approved-soul'
import { getActiveForkStore } from '../fork-store/fork-store'
import { readRegularFileVersion } from '../filesystem/scoped-atomic-file-replacement'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { runtimeAskAnnouncer } from './assistant-ask-announce'
import { askFingerprint, finishAsk, heldMessage, queueAsk } from './assistant-ask-store'

export const SOUL_PROPOSAL_METHOD = 'bots.fork.proposeSoul'

type SoulOrigin = {
  actor: string
  actorSessionId: string | null
  actorKind: 'bot' | 'worker'
  request: string
  grantId: string | null
}

const SoulReview = lazyZodSchema(() =>
  z.strictObject({
    botId: z.uuid(),
    soul: z.string().min(1).max(20_001),
    home: z.string().min(1),
    baseline: z.string().nullable(),
    revision: z.string().nullable(),
    origin: z.strictObject({
      actor: z.uuid(),
      actorKind: z.enum(['bot', 'worker']),
      actorSessionId: z.string().nullable(),
      request: z.string().regex(/^[a-f0-9]{64}$/),
      grantId: z.uuid().nullable()
    })
  })
)

export { canonicalBotHome, soulRequestHash } from '../bots/bot-approved-soul'

export async function queueSoulReview(
  runtime: OrcaRuntimeService,
  bot: Bot,
  text: string,
  origin: SoulOrigin,
  beforeQueue?: () => void
) {
  const { soul } = ForkProposeSoul.parse({ botId: bot.id, soul: text })
  const home = await canonicalBotHome(bot)
  const baseline = await readRegularFileVersion(join(home, 'SOUL.md'))
  beforeQueue?.()
  const params = SoulReview.parse({
    botId: bot.id,
    soul: `${Buffer.from(soul, 'utf8').toString('utf8')}\n`,
    home,
    baseline: baseline ? soulRequestHash(baseline.bytes) : null,
    revision: approvedSoulRevision(bot.id),
    origin
  })
  const queued = queueAsk({
    method: SOUL_PROPOSAL_METHOD,
    kind: 'change-bot',
    summary: `Review ${bot.name}’s proposed SOUL.md`,
    chatSessionId: origin.actorSessionId,
    origin: { hostId: 'local', botId: origin.actor, sessionId: origin.actorSessionId },
    params
  })
  await getActiveForkStore().flush()
  if (!queued.repeat) {
    runtimeAskAnnouncer(runtime)(queued.ask)
  }
  return { heldForOwner: { askId: queued.ask.id, message: heldMessage(queued) } }
}

export function matchesSoulReview(ask: AssistantAsk, version: unknown): boolean {
  return (
    version === ask.fingerprint &&
    ask.fingerprint === askFingerprint(ask.method, ask.params) &&
    SoulReview.safeParse(ask.params).success
  )
}

export async function recordSoulDecline(ask: AssistantAsk): Promise<void> {
  const draft = SoulReview.safeParse(ask.params)
  if (draft.success) {
    const store = getActiveForkStore()
    store.write('assistant.ownerAction', randomUUID(), {
      ...draft.data.origin,
      at: Date.now(),
      command: 'bots.fork.applyApprovedSoul',
      actorSessionId: draft.data.origin.actorSessionId ?? undefined,
      ownerDecision: 'declined',
      result: 'declined'
    })
    await store.flush()
  }
}

export async function applyApprovedSoul(
  runtime: OrcaRuntimeService,
  ask: AssistantAsk
): Promise<string> {
  const store = getActiveForkStore()
  const draft = SoulReview.parse(ask.params)
  const id = randomUUID()
  const event = {
    at: Date.now(),
    command: 'bots.fork.applyApprovedSoul',
    ownerDecision: 'approved',
    ...draft.origin,
    actorSessionId: draft.origin.actorSessionId ?? undefined
  }
  let status: 'done' | 'failed' = 'failed'
  let message = 'SOUL.md changed before approval. Review a fresh draft.'
  try {
    store.write('assistant.ownerAction', id, { ...event, result: 'started' })
    await store.flush()
    const bot = runtime.bots.list().find(({ id: botId }) => botId === draft.botId)
    if (!bot || (await canonicalBotHome(bot)) !== draft.home) {
      throw new Error('The approved bot home changed.')
    }
    if (
      await saveApprovedBotSoul({
        bot,
        home: draft.home,
        text: draft.soul,
        expectedRevision: draft.revision,
        matchesDisk: (bytes) => (bytes ? soulRequestHash(bytes) : null) === draft.baseline,
        assertStillRegistered: () => {
          if (
            !runtime.bots
              .list()
              .some((entry) => entry.id === draft.botId && entry.folder === bot.folder)
          ) {
            throw new Error('The approved bot was removed or moved.')
          }
        }
      })
    ) {
      status = 'done'
      message = 'Your owner approved the reviewed SOUL.md and Orca saved that version.'
    }
  } catch {
    message = 'Orca could not safely save the approved SOUL.md. Review a fresh draft.'
  }
  store.write('assistant.ownerAction', id, {
    ...event,
    result: status === 'done' ? 'succeeded' : 'failed'
  })
  finishAsk(ask.id, status, message, store)
  await store.flush()
  return message
}
