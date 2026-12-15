# 13. Clickable Needs you cards (Chat and Items, desktop and phone)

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

4 of 4 commits from areas file 13 referenced (checked with a grep loop over `13.commits.txt`).

## Unverified

- Exact JSON parent path of the `goAhead` / `holdOff` i18n keys.
- That older clients without `questionEventId` keep upstream behaviour (read from the condition, not tested).
- Per-file roles of `MobileBotItemsTab.tsx`, `MobileBotItemAskCard.tsx`, `MobileSessionSurface.tsx` beyond "wired".
