// Plan 7: in a room conversation the owner started, a bot naming another bot wakes it, and nothing
// limited that chain: two bots naming each other could run turns until stopped by hand. Every bot a
// mention wakes under one owner post now counts against one budget; past it the room says it paused
// (the line Orca's room already draws for a hand-off cap) and wakes no one more until the owner posts.
import type { BotGroupMessage, BotGroupTurn } from '../../shared/bots/bot-group'
import type { BotGroupRuntime } from '../bots/bot-group-runtime'

/** Bots woken by mentions under one owner post, all bots together. The same as the handover budget
 *  per request (MAX_HANDOVERS_PER_REQUEST), so a request costs at most as many extra bot turns
 *  whether it travels by handovers or by room mentions. It also bounds depth: each hop wakes one. */
export const MAX_ROOM_MENTIONS_PER_POST = 12

const PAGE = 100

/** Mention-woken lines under `root`, read back from the newest line to the post. */
function wokenUnder(groups: BotGroupRuntime, root: BotGroupMessage): number {
  let count = 0
  let before = Number.MAX_SAFE_INTEGER
  for (;;) {
    const page = groups.store.roomMessages(root.groupId, root.threadId, PAGE, before)
    for (const line of page) {
      if (line.sequence > root.sequence && line.mentioned && line.rootRequestId === root.id) {
        count += 1
      }
    }
    const oldest = page[0]
    if (!oldest || page.length < PAGE || oldest.sequence <= root.sequence) {
      return count
    }
    before = oldest.sequence
  }
}

/** The members a reply named that may still be woken under `root`. `stop` saves the room's paused
 *  line, once per post, when some were cut; it reports whether it saved one. Run both in the room's
 *  queue, so no other hand-off counts in between. */
export function limitRoomMentions<T extends { id: string }>(
  groups: BotGroupRuntime,
  root: BotGroupMessage,
  speaker: BotGroupTurn,
  named: readonly T[]
): { named: T[]; stop: () => boolean } {
  const left =
    named.length === 0 ? 0 : Math.max(0, MAX_ROOM_MENTIONS_PER_POST - wokenUnder(groups, root))
  const cut = named.length > left
  const lineId = `mention-limit:${root.id}`
  return {
    named: named.slice(0, left),
    stop: () => {
      if (!cut || groups.store.message(lineId)) {
        return false
      }
      groups.store.append({
        id: lineId,
        groupId: root.groupId,
        ...(root.threadId ? { threadId: root.threadId } : {}),
        rootRequestId: root.id,
        rootSequence: root.sequence,
        author: { kind: 'bot', id: speaker.botId, name: speaker.botName },
        text: `Paused after ${MAX_ROOM_MENTIONS_PER_POST} hand-offs. Reply to continue.`,
        createdAt: Date.now(),
        pausedAfter: MAX_ROOM_MENTIONS_PER_POST,
        turns: []
      })
      return true
    }
  }
}
