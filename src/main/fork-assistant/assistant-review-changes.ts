// Plan 9.2 stage 2 (A46): a change the review would make to another bot. Orca reads that bot's
// current SOUL.md or skill, a second run with no tools drafts the whole new file, and Orca proposes
// it: an ask, or done at once when "always allow" covers it and the change came from the owner's own
// turns. A change drawn from anything else always asks.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { clipForOwner } from '../../shared/fork-assistant/assistant-asks'
import { botHomeFolder } from '../bots/bot-home'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { recordActivity } from './assistant-activity'
import { runtimeAskAnnouncer } from './assistant-ask-announce'
import { ownerCall } from './assistant-owner-call'
import { queueAsk } from './assistant-ask-store'
import { alwaysAllows } from './assistant-always-allow'
import { assistantBotId } from './assistant-mark'
import type { ReviewDraft } from './assistant-review'
import type { ReviewRun } from './assistant-review-excerpts'
import { queueSoulReview, soulRequestHash } from './assistant-soul-approval'

const FILE = /BEGIN FILE\n([\s\S]*?)\n?END FILE/

export type Target = { kind: 'soul' } | { kind: 'skill'; name: string }

export function readTarget(target: string): Target | null {
  if (target === 'soul') {
    return { kind: 'soul' }
  }
  const skill = /^skill:([a-z0-9][a-z0-9-]{0,63})$/.exec(target)
  return skill ? { kind: 'skill', name: skill[1]! } : null
}

export function changePrompt(
  botName: string,
  target: Target,
  current: string,
  finding: string
): string {
  const what = target.kind === 'soul' ? `${botName}'s SOUL.md` : `${botName}'s skill ${target.name}`
  return [
    `Orca review, second stage, not a chat. You have no tools. Draft the whole new text of ${what}, changed only as this finding needs. Reply with the new text between a line BEGIN FILE and a line END FILE, nothing else.`,
    `## Finding\n\n${finding}`,
    `## The current text\n\n${current || '(none yet)'}`
  ].join('\n\n')
}

export type ChangeDeps = {
  /** A run with no tools; its reply, or null. */
  draft: (prompt: string) => Promise<string | null>
  runtime: OrcaRuntimeService
}

/** Drafts and proposes each change; one activity line per change. */
export async function proposeReviewChanges(
  run: ReviewRun,
  changes: ReviewDraft['changes'],
  deps: ChangeDeps
): Promise<void> {
  const { runtime } = deps
  // A closed bot's run writes only its own findings (plan 9.2): it proposes nothing.
  for (const change of run.sort === 'closed' ? [] : changes) {
    const bot = runtime.bots
      .list()
      .find((entry) => entry.name.toLowerCase() === change.bot.toLowerCase())
    const target = readTarget(change.target)
    if (!bot || !target) {
      continue
    }
    const path =
      target.kind === 'soul'
        ? join(botHomeFolder(bot), 'SOUL.md')
        : join(botHomeFolder(bot), 'skills', target.name, 'SKILL.md')
    const current = await readFile(path, 'utf8').catch(() => '')
    const text = FILE.exec(
      (await deps.draft(changePrompt(bot.name, target, current, change.text))) ?? ''
    )?.[1]?.trim()
    if (!text) {
      recordActivity({
        line: `The review's change to ${bot.name} could not be drafted; nothing was proposed.`
      })
      continue
    }
    if (target.kind === 'soul') {
      const actor = runtime.bots.list().find((entry) => entry.id === assistantBotId())
      if (actor) {
        await queueSoulReview(runtime, bot, text, {
          actor: actor.id,
          actorSessionId: actor.chatSessionId ?? null,
          actorKind: 'bot',
          grantId: null,
          request: soulRequestHash(`review:${run.key}`)
        })
      }
      continue
    }
    const reason = `From the review (${run.key}): ${change.text.slice(0, 300)}`
    const method = 'bots.fork.proposeSkill'
    const params = { botId: bot.id, skill: target.name, content: text, reason }
    const summary = `Give ${bot.name} the skill ${target.name}: ${clipForOwner(change.text, 200)}`
    const assistant = runtime.bots.list().find((entry) => entry.id === assistantBotId())
    const home = assistant?.chatSessionId ?? null
    const call = {
      method,
      kind: 'change-bot',
      chatSessionId: null,
      botNames: [bot.name],
      recipients: null
    }
    // "Always allow" never applies to a change drawn from anything but the owner's own turns (plan 5.3).
    if (run.sort === 'yours' && alwaysAllows(call)) {
      const result = await ownerCall(runtime)(method, params)
      recordActivity({
        line: result.ok
          ? `Did it without asking (always allow): ${summary}`
          : `${summary}: failed (${result.message})`
      })
      continue
    }
    const queued = queueAsk({
      method,
      kind: 'change-bot',
      summary,
      params,
      chatSessionId: home,
      ...(assistant ? { origin: { hostId: 'local', botId: assistant.id, sessionId: null } } : {})
    })
    if (queued.repeat === null) {
      runtimeAskAnnouncer(runtime)(queued.ask)
    }
  }
}
