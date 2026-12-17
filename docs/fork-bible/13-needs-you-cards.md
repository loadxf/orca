# 13. Clickable Needs you cards (Chat and Items, desktop and phone)

> The commits listed in each section are the authoritative source. The faithful cherry-pick replay (entry doc
> section 2.1-2.2) is the proven rebuild path. The How text below is a guide to what those commits do.

When a bot moves an item to Needs you, Orca Blue shows a live question card under the chat note that made the move
and under the item's row in the Items list (and in the item view for questions with no question lines), on desktop
and phone, in single-bot chats and group rooms. One click answers: the agent's options when it gave them, otherwise
fallback replies **Go ahead** / **Hold off** plus **Other...** (own words). The answer goes through the item's normal
comment path, so every view updates at once, the item moves back to In progress, and the bot is mailed. The host
records an answer only while the exact question or bare move it names still waits, so a stale card or a second device
cannot answer twice or wake the bot twice. The phone web eager bundle cap was raised 12 KiB to fit the phone cards.
All commits are dated 2026-12-13; apply in listed order.

## 13.1 One-click Needs you cards (desktop and phone)

**What**: Cards under chat notes and Items rows; fallback replies for questions without options, prose asks and bare
moves; the CLI help and bot preamble tell bots to pass `--option` so owners can answer in one click. The ask advisor
gains a `no_options` tip.

**Why**: Commit `bef3dcff6a4`: "answer Needs you items from Chat and Items in one click"; picks go "through the item's
own comment path (pending store, request id, question id), so both views update at once, a reply for a replaced
question is refused, and the answer moves the item to In progress and mails the bot."

**How**:

- Shared logic `src/shared/bots/bot-item-needs-you-card.ts`:
  - `botItemNoteNeedsYou(note)` -> `BotItemNoteNeedsYou[]` (`{ uid, moveId? }`, last move per item in the note).
  - `botItemNoteCanAsk(noteId)`: only host note ids `w<n>` (bot write) / `m<n>` (mailed change) carry cards.
  - `botItemNoteEntriesWithMoveIds(noteId, entries)`: back-fills `eventId` for older notes so folded notes keep moves.
  - `botItemLatestNeedsYouMove(events)`, `botItemNoteHoldsLatestAsk(noteId, events, moveId?)`: only the note showing
    the newest move carries the live card.
  - `BotItemNeedsYouTarget` = `{kind:'ask', askId, decision}` | `{kind:'prose', questionId, text}` |
    `{kind:'move', moveId}`; `botItemNeedsYouTarget(item, events)` returns null when not `needs_you`, for multi-question
    or multi-pick asks (the item page handles those), or when another ask waits (`waitingAsk`).
  - `botItemNeedsYouSend(target, words)` -> `{ questionId, plain, intent? }` (`move` is sent `plain: true` so a question
    asked meanwhile stays open).
  - `botItemShapeWithFallbackReplies(shape, fallback)` fills empty `decisions[].replies`.
- Note entries: `src/shared/bots/bot-item-note.ts` status entry gains `eventId?: string`; built from
  `botItemEventId(event.id)`. Journal schema `src/main/native-chat/agent-session-journal/journal-storage-bot-schema.ts`
  adds optional `eventId` to the persisted note entry. `bot-item-note-runs.ts` keeps it when folding.
- Pending comments `src/shared/bots/bot-item-pending-comments.ts`: store gains `current()` so a second click in the
  same moment sees the first send. `src/shared/bots/bot-item-question-answers.ts`: `botItemProseQuestionLine(item)`.
- Advice `src/shared/bots/bot-item-ask-advice.ts`: new reason `no_options` with text telling the bot to give
  `--ask` with `--option` per choice.
- Desktop UI: `src/renderer/src/components/bots/items/BotItemNeedsYouCard.tsx` (`BotItemNeedsYouCard`,
  `BotItemNeedsYouAnswers`, type `BotItemNeedsYouOpen`), `bot-item-fallback-replies.ts`
  (`useBotItemFallbackReplies()`), `use-bot-item-prose-line.ts` (`useBotItemProseLine`); hooked into
  `BotItemsList.tsx`, `BotItemView.tsx`, `BotItemQuestionLines.tsx`, `use-bot-item-question-steps.ts`,
  `bot-item-open.ts`, `BotNeedsYouSection.tsx`; chat side
  `src/renderer/src/components/native-chat/bot-items/NativeChatBotItemNeedsYouCards.tsx` rendered from
  `NativeChatBotItemNoteRow.tsx`. Fixture `BotItemNeedsYouCard.fixture.tsx`.
- i18n: `src/renderer/src/i18n/fork-en.json` and `mobile/src/i18n/locales/en.json` keys `goAhead`
  ("Go ahead"), `goAheadDetail`, `holdOff` ("Hold off"), `holdOffDetail`.
- Host: `src/main/bots/bot-items-owner.ts` (see 13.2) and bot wording in `src/cli/specs/bot-items.ts` (`bot item set`
  help for `--status needs-you`) and `src/main/bots/bot-preamble.ts` (Needs you rule: "each --option becomes a button
  your owner clicks ... without them your owner only gets Go ahead and Hold off").

Behaviour rules (code at `main`):

- `botItemNoteNeedsYou(note)` walks `note.entries` in order; for each entry with `event === 'status'` and
  `to === 'needs_you'` it deletes then re-inserts the uid in a `Map`, so the result has one entry per item, ordered
  by that item's last move, carrying `moveId` only when the entry has `eventId`.
- `botItemNoteCanAsk(noteId)` is the regex `/^([wm])(\d+)$/`; any other note id (fixtures, tips) gets no card.
- `botItemNoteEntriesWithMoveIds(noteId, entries)`: only for a `w<n>` note, a status entry without `eventId` gets
  `eventId = botItemEventId(n)` (the write's last event is the move). `m<n>` notes are left unchanged.
- `botItemNoteHoldsLatestAsk(noteId, events, moveId?)`: false when the id does not match, or `events` has no move to
  Needs you. With `moveId`, true only if its number equals the newest move's. Without it: a `w<n>` note holds when
  the newest move's number is `n`; an `m<n>` note holds when event `n` is among `events`, newest move >= `n`, and
  event `n`'s `at` equals the move's `at` (same write time).
- `botItemNeedsYouTarget(item, events)` decision order: (1) `status !== 'needs_you'` -> null. (2) With
  `item.question`: if `waitingAsk` is set and differs from `question.eventId` -> null; no `decisions` -> `prose`
  (text trimmed); exactly one decision that is not (`multi` with replies) -> `ask`; anything else -> null.
  (3) Without a question: `move` = newest Needs you move only when `waitingAsk === undefined`; null if none.
- `botItemNeedsYouSend(target, words)`: `ask` -> `plain: false`, intent `{ askId, shape: { body: '', decisions:
  [decision] }, answers: [words] }`; `prose` -> `plain: false`, intent with empty `decisions` and `answers`;
  `move` -> `{ questionId: moveId, plain: true }` and no intent.
- `botItemShapeWithFallbackReplies(shape, fallback)` returns `shape` unchanged unless some decision has no replies;
  those decisions become `{ question, replies: [...fallback] }` (dropping `multi`, so they pick one at a time).
- `bot-item-ask-advice.ts`: `no_options` fires whenever at least one `--ask` question has zero options (`bare.length
  > 0`), independent of `prose_choices`, which additionally needs choices written in prose.
- Desktop card (`BotItemNeedsYouCard.tsx`), call order: `BotItemNeedsYouCard({ bot, uid, listed?, moveId?, place:
  'chat' | 'list', open, noteId? })` keys a module-level `settledNotes` set by `botRefKey(bot)\0uid\0noteId`; it
  renders nothing when the key is settled or when `botItemLastRead(bot, uid)` already shows the item not
  `needs_you` with `lastEventId` >= the note's move (`notedAt` = `moveId` number, else the note id's digits).
  `LiveCard` reads `useBotItemView(bot, uid, listed)`; while the item is `needs_you` and the read lacks the move or
  the waiting ask (`botItemHostWaitingAsk`), it calls `loadEarlier()` until `hasEarlier` is false. A note is marked
  settled (`past`) when the item was deleted, or a read at or after the move shows it not `needs_you`, or shows it
  not holding the newest move. It draws nothing until `eventsRead`, and never when not `needs_you` or not `holds`.
- `BotItemNeedsYouAnswers({ bot, item, view, place: 'chat' | 'list' | 'view', openItem })`: its `send` drops a
  second send when `pending.current()` already has a non-failed entry with the same `origin` (question id) whose
  answered line indexes overlap (or either answers the whole question). The answer key is the waiting ask id, else
  `item.question.eventId`, else the newest move id. Returns null when not `needs_you`, when `place === 'view'` and an
  ask with lines waits (the Activity card answers that), or when the question has decisions whose event is not yet
  read (`askUnread`, so fallback replies never replace real options). Body priority: failed send (Not sent, Retry
  unless `mayHaveArrived`, Discard) > `BotItemQuestionLines` for an ask > "Sending..." > the prose question (or
  `fork.bots.needsYou.continueQuestion` "How should {{name}} continue?") with `useBotItemFallbackReplies()` rows.
  A fallback pick sends via `answerProse`: with a question, `plain: false` and intent `{ askId: questionId, shape:
  NO_ASK, answers: [] }`; without, `plain: true` naming the move. Edit or Other opens the item's comment box with
  the words (`requestBotItemAnswer`). `place === 'chat'` wraps it in `NativeChatCardFrame` with heading
  `fork.bots.needsYou.heading` and the ask body (3 lines); list rows indent it `pl-8`.
- Chat hook: `NativeChatBotItemNeedsYouCards({ note })` renders only when `botItemNoteCanAsk(note.noteId)` and the
  note moved items. The bot is the note's `owner.botId` on the chat's runtime host (`getRuntimeTargetHostId`, else
  `ownBotHost()`), else the bot whose workspace is the chat's worktree; nothing when none. Opening from chat uses
  `openBotItem` directly when the chat shows that bot, else `openBotHomePanelFromSidebar(bot, open)`.
- `useBotItemFallbackReplies()` returns two replies, both `recommended: false`: Go ahead ("Continue with your best
  judgment") and Hold off ("Don't continue until I reply").

Per-commit notes:

- `bef3dcff6a4`: adds the shared card logic file, the desktop chat and Items cards, fallback replies, the
  `no_options` advice, the note `eventId` field and the CLI and preamble text telling bots to pass options.

**Tests**: `src/shared/bots/bot-item-needs-you-card.test.ts`, `src/shared/bots/bot-item-ask-advice.test.ts`,
`src/renderer/src/components/bots/items/BotItemCommentCard.test.tsx`.

**Commits**: `bef3dcff6a4`.

**Removals / upstream behaviour altered**: Upstream allowed an optionless pick-several question without advice; now
any bare question triggers `no_options`. CLI help and preamble text changed (upstream prompt text).

**Gotchas**: `bot-preamble.ts` and `bot-items.ts` CLI spec are upstream hot spots and carry other fork edits
(assistant rules); merge the text, not the file.

## 13.2 Answer exactly once, on every surface

**What**: Each answer names the question or bare move it replies to; the host refuses one that no longer matches.
Folded and bulk notes keep each item's move id; chat cards read back to the move rather than guessing from a short
page; phone gets the same cards in Items, groups and chat.

**Why**: Commit `7804c64f925`: "so a second device or a stale card can't record a second answer or wake the bot twice."

**How**:

- `src/main/bots/bot-items-owner.ts` (`BotItemsOwner`): the reply path computes `current` (the item's
  `questionEvent` while `needs_you`) and, for a Needs you with no question, `move` from new private
  `lastNeedsYouMove(uid)` (SQL over `item_events`, `kind = 'status'` and `json_extract(data,'$.to') = 'needs_you'`,
  newest id). If `questionEventId` matches none of `current`, `waitingAsk`, `move`, it throws
  `BotItemError('item_changed', "Item N has a new question" | "isn't waiting on that question any more")`. A
  move-named answer is not recorded as answering a question (`named` undefined). `botQuestion` only accepts bot
  `commented` events. Helper `eventIdOf(row)`.
- Reply path order in `BotItemsOwner` (owner comment with optional `questionEventId`, `plain`): (1) a repeated
  `requestId` returns the earlier event (`ownerCommentByRequest`). (2) `current = status === 'needs_you' ?
  item.questionEvent : null`; `question = botQuestion(current)`. (3) `waitingAsk` only for open statuses; `asking
  = question !== null || waitingAsk !== null`. (4) `move = lastNeedsYouMove(uid)` only when `questionEventId` is
  given, the item is `needs_you` and `current === null`. (5) Refuse when `questionEventId` is given and equals none
  of `current`, `waitingAsk`, `move`; the message is "has a new question" when `asking`, else "isn't waiting on
  that question any more". (6) `named = questionEventId === move ? undefined : questionEventId`; `answeringId =
  asking && !plain ? (named ?? waitingAsk ?? question.id) : null`. (7) Skipped questions are recorded only when the
  answer `named` its ask and `skipped` is non-empty, so a delayed answer never closes a newer ask.
- An answer with no `questionEventId` skips step 5 entirely, which is the older-client path.

Per-commit notes:

- `7804c64f925`: makes the host refuse an answer naming a question or move that no longer waits, keeps move ids in
  folded and bulk notes, reads chat cards back to the move, and adds the first phone cards.
- Phone (first version): `mobile/src/bots/items/MobileBotItemNeedsYouAnswers.tsx` and
  `mobile/src/session/native-chat/transcript/messages/MobileNativeChatBotItemNeedsYouCards.tsx` (both later deleted
  in 13.3), wired from `MobileBotItemsTab.tsx`, `MobileBotItemAskCard.tsx`, `MobileNativeChatBotItemNoteRow.tsx`,
  `MobileBotGroupItems.tsx`, `MobileBotGroupRoom.tsx`, `MobileSessionSurface.tsx`.

**Tests**: `src/main/bots/bot-items-needs-you-answer.test.ts` ("records an answer to a question once: a second device
naming it is refused", "refuses an answer naming a question once the item is closed", "answers a Needs you that asks
nothing by its move, once, and never a question asked since").

**Commits**: `7804c64f925`.

**Removals / upstream behaviour altered**: The host's stale-reply refusal now applies even when not `asking`, and to
closed items.

**Gotchas**: Older clients that send no `questionEventId` keep upstream behaviour.

## 13.3 Single phone card for Items, group rooms and chat

**What**: One phone card component serves Items, a group's Items and chat notes. A bare move answers inline from the
list; a group room's member notes carry their own bot's card, routed through the item's host. A paged structured ask
reads back its real choices; a failed answer's Discard unlocks every view; an old note stays settled while a reopened
item's new note gets a card.

**Why**: Commit `648cf7a9f1d` body (as above).

**How**: `mobile/src/bots/items/MobileBotItemNeedsYouCard.tsx` (`MobileBotItemNeedsYouCard`,
`MobileBotItemNoteNeedsYouCards`), `mobile/src/bots/items/bot-item-fallback-replies.ts`
(`phoneBotItemFallbackReplies(t)`, `phoneBotItemTargetQuestion`), new `mobile/src/bots/MobileBotGroupRoomPosts.tsx`
(`MobileBotGroupRoomPosts`, split from `MobileBotGroupRoom.tsx`), changes in `MobileBotPanel.tsx`,
`MobileBotItemPage.tsx`, `mobile/src/bots/bot-item-open.ts`.

Behaviour rules (code at `main`):

- `BotItemAnswerContext` (`mobile/src/bots/bot-item-open.ts`) carries a `BotItemAnswerHost`: `{ client: RpcClient |
  null, hostKey, hostId, hostName, bot?: { id, name }, reads(botId) => number, open?(botId, uid), online,
  showToast(message) }`. `bot` is the chat's bot for notes that name no owner; `reads` is a per-bot counter that
  makes cards re-read when the bot's items may have moved; with no `open` the card offers no Other....
- `MobileBotItemNoteNeedsYouCards({ note })` returns null without a context host, without a bot (note owner, else
  `host.bot`) or when `botItemNoteCanAsk(note.noteId)` fails; otherwise one `MobileBotItemNeedsYouCard` per
  `botItemNoteNeedsYou(note)` entry, with `note={{ id, moveId }}`.
- `MobileBotItemNeedsYouCard` keys a module-level `settledNotes` set by `hostKey\0botId\0uid\0noteId` and renders
  nothing once settled. `LiveCard` reads `usePhoneBotItemView({ client, uid, reads })` and pending comments keyed by
  `botItemAskCardKey(hostKey, botId, uid)` with draft key `botItemCommentDraftKey(hostId, uid)`. While the item is
  `needs_you`, has no move in its read and `hasEarlier`, it calls `loadEarlier()`. Settling (`past`) uses the same
  rule as the desktop card (deleted / not found, or a read at or after the move showing it answered or no longer the
  newest move). The target comes from the shared `botItemNeedsYouTarget(item, events)` (only when the note holds the
  newest move); with no target the card draws nothing, so multi-question and multi-pick asks are left to the page.
- Answer: a tap is ignored while `pending.current()` has a non-failed entry with the same origin; otherwise
  `botItemNeedsYouSend(target, words)` gives `questionId`, `plain`, `intent`, and `pending.send` posts after the
  newest read event. Replies are the decision's own replies for an `ask` that has some, else
  `phoneBotItemFallbackReplies(t)` (Go ahead, Hold off). Chips are disabled when `!host.online` or the read failed.
  The question text is `phoneBotItemTargetQuestion(target, t, ownerName)`: the decision's question, the prose
  text, or "How should {{name}} continue?" for a move, capped at 4 lines.
- Group rooms: `MobileBotGroupRoomPosts` provides a context host built from the group's own `client`,
  `hostBotsKey(hostId)`, `memberItemReads(itemReads, botId)` and `connected`, or `null` when the group's host does
  not serve items (`answers` false), so member notes get cards answered on the group's host. Posts render in
  `botGroupRoomOrder(messages)`.

Per-commit notes:

- `648cf7a9f1d`: replaces the two earlier phone card files with one `MobileBotItemNeedsYouCard` shared by Items,
  group Items and chat notes, splits `MobileBotGroupRoomPosts` out of the room, and routes answers through each item's host.

**Tests**: covered by 13.1/13.2 shared and host tests; no phone-specific test file added.

**Commits**: `648cf7a9f1d` (replaces 13.2's `MobileBotItemNeedsYouAnswers.tsx` and
`MobileNativeChatBotItemNeedsYouCards.tsx`, both deleted).

**Removals / upstream behaviour altered**: None upstream (removed files were fork-added in 13.2).

**Gotchas**: Group rooms must route answers to each member bot's own host.

## 13.4 Phone web eager bundle cap +12 KiB

**What**: The phone web bundle verifier's eager cap rises from 13,000,704 to 13,012,992 bytes.

**Why**: Commit `9d48fef984f`: "Owner-approved: 13,000,704 to 13,012,992 bytes. Measured eager is 13,011,301."

**How**: `config/scripts/build/mobile-web-app/verify-mobile-web-app-bundle.mjs`:
`MOBILE_WEB_APP_BUNDLE_MAX_EAGER_BYTES = 12 * 1024 * 1024 + 420 * 1024` (was `+ 408 * 1024`), with comment
"+12 KiB for Needs you cards answered from phone Items and Chat, group rooms included, to 13,011,301; owner-approved
(2026-12-13)." Verified arithmetic: 12,582,912 + 417,792 = 13,000,704; 12,582,912 + 430,080 = 13,012,992.

**Tests**: the verifier itself (build step).

**Commits**: `9d48fef984f`.

**Removals / upstream behaviour altered**: Raises a fork budget (the cap was already raised by earlier fork commits
listed in the same comment block).

**Gotchas**: Any further phone UI must re-measure; headroom after this change is 1,691 bytes.

## Coverage

4 of 4 commits referenced, checked by script against the Appendix A rows for this section.

## Unverified

- Exact JSON parent path of the `goAhead` / `holdOff` i18n keys.
- That older clients without `questionEventId` keep upstream behaviour (read from the condition, not tested).
- Per-file roles of `MobileBotItemsTab.tsx`, `MobileBotItemAskCard.tsx`, `MobileSessionSurface.tsx` beyond "wired".
