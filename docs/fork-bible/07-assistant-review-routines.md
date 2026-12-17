# 07. Assistant: reading every bot, the nightly review, routines and skills

This area gives the assistant (the owner's personal bot, created in area 05) its reach and its unasked work. The assistant's own chats read every bot's memory and chats and may search chat history and bot memory; it keeps a profile of its owner in `USER.md`. A set of owner-only limits (message level, quiet hours, daily caps) bounds everything it does unprompted. A nightly review reads every bot chat's finished turns, sorts them by whose words they are, and writes memory, profile lines, per-bot findings and proposed changes to other bots, with provenance rules that stop a stranger's or another bot's words from teaching it about the owner. Routines (morning brief, end-of-day summary, inbox triage, meeting prep) are gathered by Orca and written by a tool-free run; a follow-up routine is an ordinary schedule with tools; new routines are announced. "Learn this" turns a session into a skill, and a curator archives skills unused for 60 days. The later fix commits (from PR #13, "Fix the Bots and Assistant defects from the full scan and its review") harden provenance (Gmail SENT, organizer email, mail target), undo, local-day accounting, review markers and run time limits. Most new code lives in `src/main/fork-assistant/`; the upstream hook points are few and listed per feature.

Prerequisites from other areas: the fork store (`getActiveForkStore`, area 01), bot homes and memory sharing (`forkMayReadBot`, `readBotMemorySharing`, area 04), the assistant's identity, ask store, outside chats and tool-free agent (`assistantBotId`, `isAssistantBot`, `queueAsk`, `isAssistantOutsideChat`, area 05), and its activity list, outside-turn watcher and provider check (`recordActivity`, `watchAssistantOutsideTurns`, `checkAssistantProvider`, area 06). Apply this area after those.

Plan references in code comments ("Plan 7.4", "Plan 9.2", "decision A3", "P12") point to the assistant design plan. That plan is not in `docs/`; the comments and commit messages are the record used here.

---

## 1. The assistant reads every bot's memory and chats [A36]

**What**: The assistant's own chats (not agents it starts) pass the fork's memory/chat sharing check for every bot, including a bot set to "No bots". No other bot gains anything. Each bot's memory sharing settings page (other than the assistant's own) adds the line "Your assistant reads this bot, whatever this says."

**Why**: Commit message: "Decision A3: the assistant's own chats (not its agents) pass the fork's sharing rule for every bot, a bot set to share with no bots included; no other bot gains anything."

**How**:

- `src/main/fork-bots/fork-memory-sharing.ts`, `forkMayReadBot(...)`: after the existing guard that protects the assistant's own memory from others, insert:
  `if (caller.kind === 'bot' && !caller.agent && isAssistantBot(caller.botId, store)) return true`.
  Order matters: the assistant-protection check stays first, so other bots still cannot read the assistant.
- `src/renderer/src/components/fork-bots/ForkBotMemorySharing.tsx`: the group's `foot` appends `t('fork.bots.memorySharing.assistantReads', ...)` when `settings.assistantBotId && settings.assistantBotId !== bot.id`.
- Catalog key `fork.bots.memorySharing.assistantReads` in `src/renderer/src/i18n/fork-en.json`.

**Tests**: `src/main/fork-assistant/assistant-reads.test.ts` (cases added for a "none" bot read by the assistant, refused for its agents and other bots).

**Commits**: `66d1268fda0`.

Per-commit notes:

- `66d1268fda0`: added the assistant bypass to `forkMayReadBot` in `fork-memory-sharing.ts`, the "Your assistant reads this bot" line in `ForkBotMemorySharing.tsx`, and new cases in `assistant-reads.test.ts`.

**Removals / upstream behaviour altered**: None upstream; changes the fork's own sharing rule.

**Gotchas**: Every consumer of `forkMayReadBot` (memory read, chat reads, `bots.fork.searchMemory` below) inherits this. Keep `!caller.agent` or the assistant's workers gain everything.

---

## 2. Search across chats with the assistant [A37]

**What**: When the assistant exists and the owner never set "search across chat history" (`aiVaultSearch` undefined in settings), Orca switches it on. The `aiVault.searchSessions` RPC, previously the owner's (app's) only, also accepts calls from the assistant's own chats (not its agents, not other bots).

**Why**: Commit message and `assistant-search.ts` header: the assistant reads every bot's chats (A36), so it may search them.

**How**:

- New `src/main/fork-assistant/assistant-search.ts`, `assertMaySearchSessions(context)`: returns when `forkCallerOf(context)` is a non-agent bot whose `botId === assistantBotId()`; otherwise calls `assertForkAppRead(context, 'Search across chat history')`.
- Upstream hook: `src/main/runtime/rpc/methods/history/ai-vault.ts`, the search method handler. The fork had replaced upstream's handler guard with `assertForkAppRead(...)` (area 04/06); this commit swaps it for `assertMaySearchSessions(context)` and drops the `assertForkAppRead` import.
- `src/main/fork-assistant/assistant-startup.ts`, `startAssistant`: the `ensure()` closure now chains `.then((bot) => bot && store.getSettings().aiVaultSearch === undefined ? runtime.setSessionSearchEnabled(true) : undefined)` after `ensureAssistant(...)`.

**Tests**: None specific. Reason not recorded.

**Commits**: `a6a09b4aa7f`.

Per-commit notes:

- `a6a09b4aa7f`: added `assistant-search.ts` with `assertMaySearchSessions`, swapped it into the `ai-vault.ts` search handler, and made `startAssistant` switch session search on when the setting was never set.

**Removals / upstream behaviour altered**: Upstream's session search default (off until the owner enables it) is flipped on once, only when the assistant exists and the setting was never touched.

**Gotchas**: `ai-vault.ts` is an upstream file that changes often; the hook is one line in the search method's handler.

---

## 3. `orca project bots` [A38]

**What**: New CLI command `orca project bots [--project <name or id>] [--json]` lists, per project that has bots, the bot names, the leader and the project's bot instructions.

**Why**: Commit message: "The read already existed (bots.fork.settings returns every project's bots, leader, hierarchy and instructions to any caller); only a command was missing."

**How**:

- New `src/cli/fork-bots/project-bots.ts`, `FORK_PROJECT_HANDLERS['project bots']`: calls `bots.fork.settings`, `project.list` and `bots.list` in parallel, joins them, filters by `--project` (lowercased name or id), prints via `printResult` with a `describe()` text form.
- `src/cli/fork-bots/bot-file-spec.ts`: new `FORK_PROJECT_COMMAND_SPECS` (path `['project','bots']`, `allowedFlags: [...GLOBAL_FLAGS, 'project']`).
- Upstream hooks: `src/cli/specs/project.ts` spreads `...FORK_PROJECT_COMMAND_SPECS` at the end of `PROJECT_COMMAND_SPECS`; `src/cli/dispatch/handler-group-manifest.ts` adds group `{ name: 'fork-project', keys: ['project bots'], load: ... FORK_PROJECT_HANDLERS }` after the upstream `project` group.

**Tests**: None. Reason not recorded.

**Commits**: `5eda9aa5733`.

Per-commit notes:

- `5eda9aa5733`: added the `project-bots.ts` CLI handler and its spec, spread the spec into `cli/specs/project.ts`, and registered a `fork-project` group in `handler-group-manifest.ts`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Both `project.ts` and `handler-group-manifest.ts` are upstream files; the handler-group key must not collide with upstream `project` keys.

---

## 4. `USER.md`, the assistant's profile of its owner [A39]

**What**: A bot's home files now include `USER.md`. For the assistant only, the preamble carries a `## USER.md` section after `## MEMORY.md`, labelled as notes to consult (not instructions) and fenced; its rules tell it to keep the profile. Other bots never load it; the assistant's outside chats get no preamble files at all (they use `assistantOutsidePreamble`).

**Why**: Commit message; code comment "Plan 3.3 (A39): the assistant's profile of its owner, loaded with its memory."

**How**:

- `src/main/bots/bot-preamble.ts`: `BotHomeFiles` gains `user?: string | null`; `readBotHomeFiles` also reads `USER.md`; `buildBotPreamble` input gains `user`, and when `assistantRulesSection(...)` is non-null it inserts `assistantUserSection(input.user ?? null)` between the MEMORY.md section and `rules`.
- `src/main/fork-assistant/assistant-rules.ts`: new `assistantUserSection(user)` (label `USER_LABEL`, body via `fenceQuotedText`, placeholder "(empty: start it as you learn about your owner)"); the "Learn as you go" rule line now mentions `USER.md`.

**Tests**: `src/main/fork-assistant/assistant-user-profile.test.ts`.

**Commits**: `a7c7fc81bb9`.

Per-commit notes:

- `a7c7fc81bb9`: made `bot-preamble.ts` read `USER.md` and place `assistantUserSection` after MEMORY.md for the assistant only, updated `assistant-rules.ts`, and added `assistant-user-profile.test.ts`.

**Removals / upstream behaviour altered**: `buildBotPreamble` / `readBotHomeFiles` are upstream bot code; they read one extra file for every bot (ignored unless the bot is the assistant).

**Gotchas**: The review (feature 8) appends to `USER.md`; it is read on chat start, so a running chat sees edits only via turn context.

---

## 5. Message level, quiet hours and daily caps [A40]

**What**: Owner-only settings for the assistant's unprompted work: level `messages` (banners/pushes), `suggestions` (no banners) or `off`; quiet hours (`quietFrom`..`quietUntil`, crossing midnight works); `messagesPerDay`; `routineRunsPerDay`; `reviewRunsPerDay`. A held banner still leaves the ask in the list. A capped schedule run of the assistant is refused with `assistant_daily_limit: ...`. The settings panel also has a "Review chats now" button (added in feature 8).

**Why**: Commit message; `assistant-limits.ts` header "what keeps the assistant's unasked work in bounds".

**How**:

- New `src/main/fork-assistant/assistant-limits.ts`. Fork-store kinds: `assistant.limits` (key `settings`) and `assistant.counts` (key `<Y-M-D local>:<kind>`, only today's kept; older keys deleted in `used()`). `DEFAULT_ASSISTANT_LIMITS = { level: 'messages', quietFrom: 22, quietUntil: 7, messagesPerDay: 10, routineRunsPerDay: 24, reviewRunsPerDay: 6 }`. Functions: `readAssistantLimits` (validates each field, hours 0-23, counts 0-1000, falls back to defaults), `writeAssistantLimits` (writes then rewrites the validated read), `inQuietHours`, `takeRun('routine'|'review')`, `assertAssistantRoutineRun(botId, assistantId)`, `takeMessage()`. With no fork store, `takeRun`/`takeMessage` return true.
- Type `AssistantLimits` in `src/shared/fork-assistant/assistant-asks.ts`.
- Upstream hook: `src/main/automations/bot-automation-launch.ts`, `createBotAutomationDispatcher`'s returned launcher, first line: `assertAssistantRoutineRun(target.bot.id, assistantBotId())`.
- `src/main/fork-assistant/assistant-ask-announce.ts`, `runtimeAskAnnouncer`: after writing the "Waiting for your OK" line in chat, `if (!takeMessage()) { notifyForkBotsChanged(); return }` before the banner.
- IPC `forkBots:readLimits` / `forkBots:writeLimits` in `src/main/ipc/fork-bots/assistant-ask-handlers.ts` (main-frame only), listed in `FORK_BOTS_IPC_CHANNELS` (`bot-chat-project-channels.ts`); preload `readLimits`/`writeLimits` in `fork-bots-api.ts` and `fork-bots-bridge.ts`.
- UI `src/renderer/src/components/fork-assistant/AssistantLimits.tsx` (`AssistantLimits`), mounted in `BotSettingsRoot.tsx` under `isAssistant`. Catalog keys `fork.assistant.limits.*`.

**Tests**: `src/main/fork-assistant/assistant-limits.test.ts`.

**Commits**: `31409a2ada7`; field fix `ca6c41d0d62` (panel re-reads what was kept after an out-of-range value; an empty field is not saved); web-client fix `17286434d12` (feature 16).

Per-commit notes:

- `31409a2ada7`: added `assistant-limits.ts` and its test, the first-line check in `bot-automation-launch.ts`, the banner gate in `assistant-ask-announce.ts`, the limits IPC and preload methods, and the `AssistantLimits.tsx` panel.
- `ca6c41d0d62`: changed `AssistantLimits.tsx` to re-read what the host kept after an out-of-range value and skip saving an empty field; its routine-hour half is described in section 12.
- `17286434d12`: made `AssistantLimits.tsx`, `AssistantAlwaysAllow.tsx`, `AssistantRoutines.tsx` and `AssistantLearnThis.tsx` treat an `undefined` answer from the web client's fallback proxy as nothing saved.

**Removals / upstream behaviour altered**: Upstream bot schedule dispatch can now throw for the assistant's bot.

**Gotchas**: The day key in `assistant.counts` uses local date fields, not ISO. Stage-2 drafts also take review runs (feature 10).

---

## 6. The review queue and per-chat markers [A41]

**What**: Every finished turn in a bot's chat (not an agent's, not a review run's own, not Orca's Look around / Tidy-up runs) queues that chat. A marker per chat records how far the review has read; a chat read through leaves the queue. The turn watcher now starts when any bot chat first launches.

**Why**: Commit message; `assistant-review-queue.ts` header "no turn is reviewed twice".

**How**:

- New `src/main/fork-assistant/assistant-review-queue.ts`. Fork-store kinds: `assistant.review.queue` (key sessionId, value `{ botId, lastTurnAt }`), `REVIEW_MARKER = 'assistant.review.marker'` (sessionId -> ms), `REVIEW_RUNS = 'assistant.review.run'` (review run sessionIds -> start ms). Functions: `noteFinishedTurn(sessionId, completedAt, store, botOfChat = forkBotOfSession)`, `markReviewRun`, `isReviewRun`, `isQueuedForReview`, `chatsToReview` (queued chats with `lastTurnAt > marker`, oldest first), `markChatsReviewed`, `markReviewed`.
- `src/main/fork-assistant/assistant-outside-turns.ts`, `onCompletion`: on any `completion` event, first skips background runs (`runtime.lookAround.botOfLook(id) !== null || runtime.lookAround.botOfTidyUp(id) !== null`, added by `e9daf5ee9c8`), then calls `noteFinishedTurn(...)` regardless of outcome, then the existing success-only outside-chat handling.
- Upstream hook: `src/main/bots/bot-structured-session-wiring.ts`, `botStructuredSessionWiring(...).resolveSessionInstructions`: calls `watchAssistantOutsideTurns()` at the top for every bot session (previously only outside chats started it).

**Tests**: `src/main/fork-assistant/assistant-review-queue.test.ts`.

**Commits**: `c2b21d9ad02`; marker semantics reworked by `66c43a8961d` (feature 9); background runs excluded by `e9daf5ee9c8`.

Per-commit notes:

- `c2b21d9ad02`: added `assistant-review-queue.ts` and its test, called `noteFinishedTurn` from `onCompletion` in `assistant-outside-turns.ts`, and started the turn watcher from `bot-structured-session-wiring.ts` for every bot chat.

**Removals / upstream behaviour altered**: None.

**Gotchas**: The watcher is lazy on purpose: installing the structured host at startup would hold app start (comment on `watchAssistantOutsideTurns`). Record growth is pruned nightly by `pruneAssistantRecords` (area 01, `56b1ca6d6fd`), which imports `REVIEW_MARKER`, `REVIEW_RUNS`, `isQueuedForReview`.

---

## 7. Review excerpts, sorted by whose words they are [A42]

**What**: For each queued chat Orca cuts bounded lines since its marker: what was asked, what the bot answered, and failed commands with exit code. Each turn gets a sort: `yours` (owner's own words), `bots` (another bot, a schedule, mail or delivery), `outside` (the assistant's outside chats), or `closed` (a bot sharing with no bots; one run per such bot). The owner's own words in a run are kept to check memory lines later.

**Why**: Commit message; header of `assistant-review-excerpts.ts`: what a run may write depends on its sort.

**How**:

- New `src/main/fork-assistant/assistant-review-excerpts.ts`: types `ReviewSort`, `ReviewRun { key, sort, lines, ownerWords, until, closedBotName? }`, `ChatForReview`; `EXCERPT_LIMITS = { lineChars: 300, chatLines: 40, runLines: 300 }`; `excerptChat(chat)`; `reviewRuns(chats)`.
- Final turn sorting (after `e9daf5ee9c8`): `turnSorts` marks a turn `yours` only when every user message in it is the owner's (`ownersMessage`: body has no `from`, `origin` or `memorySource` field, the same test Tidy-up's `otherTurns` uses); any other message makes it `bots`. Only `message` rows with role `user`/`assistant` are quoted (reasoning and system rows dropped); failed `tool-call` rows add a "command X failed (exit N)" line. Text via `nativeChatProseToMarkdown`.
- `reviewRuns` groups by key (`closed:<botId>` per closed bot), stops at `runLines`, and records `until[sessionId]` as the chat's `lastTurnAt`, or one ms before the first line that did not fit (`66c43a8961d`).

**Tests**: `src/main/fork-assistant/assistant-review-excerpts.test.ts`.

**Commits**: `dde72f006e1`; closed-bot name added in `d70a5fcdc02`; owner-only crediting, answer-only quoting and Tidy-up as owner's chat in `e9daf5ee9c8`; `until` bookkeeping in `66c43a8961d`.

Per-commit notes:

- `dde72f006e1`: added `assistant-review-excerpts.ts` with `excerptChat`, `reviewRuns` and the `EXCERPT_LIMITS` bounds, plus its test file; at this commit the first user message decided a turn's sort.

**Removals / upstream behaviour altered**: `e9daf5ee9c8` also changes `src/main/bots/bot-automation-sessions.ts`: `runtimeBotAutomationSessions(runtime, options)` gains `yours?: true`, and `src/main/bots/bot-memory-tidy-up-runtime.ts`'s `runtimeTidyUpRunner` passes `{ refuseDuringShutdown: true, yours: true }` so the assistant's Tidy-up chat is the owner's, not an outside chat.

**Gotchas**: Before `e9daf5ee9c8` the first user message set the sort, so mail arriving mid-turn was taught as the owner's. Keep the "every message" rule.

---

## 8. Review stage 1: tool-free runs, the form, Orca's checks [A43]

**What**: Per run, the assistant replies with no tools (on the tool-free agent if one is chosen) in blocks `BEGIN <KIND> [label]` ... `END <KIND>` with kinds MEMORY, USER, NOTE, SKILL <name>, BOT <name>, CHANGE <bot> <soul|skill:name>. Orca writes only what the sort allows: memory, profile and the assistant's own skills only from `yours` runs, and a MEMORY/USER line only when the owner's words cover it (else it becomes a note). A reply without the form writes nothing and its chats stay queued. Runs count against `reviewRunsPerDay`. It runs once a night (local 03:00-08:00) on the bots scheduler's minute tick, and on demand from "Review chats now".

**Why**: Commit message; `assistant-review.ts` header.

**How**:

- New `src/main/fork-assistant/assistant-review.ts`:
  - `readReviewDraft(text)`: regex `BLOCK`; SKILL names must match `^[a-z0-9][a-z0-9-]{0,63}$`; returns null when no block.
  - `coveredByOwner(line, ownerWords)`: at least 60% of the line's 4+-char words appear in the owner's words.
  - `reviewPrompt(run)` with per-sort `ALLOWED` list; excerpts fenced with `fenceQuotedText`.
  - `applyReviewDraft(home, run, draft)`: MEMORY to `MEMORY.md`, USER to `USER.md`, notes (plus uncovered MEMORY/USER lines) to `memory/notes/review.md` as `<day> (<run.key>): ...`, skills to `skills/<name>/SKILL.md` (yours only), findings via `writeFindings` (feature 9). Every write calls `recordActivity` with an undo record.
  - `runPrompt(runtime, text)`: starts a background session of the assistant (`startBotSession(..., { background: true })`), `markReviewRun(sessionId)` first, waits for the turn end via `watchBotTurnEnds(...).next(...)`, returns the message on `outcome === 'success'`, closes the session. Shared by stage 2, routines and the provider check. `runReview(runtime, run) = runPrompt(runtime, reviewPrompt(run))`.
  - `reviewNow(runtime, apply = applyReviewDraft)`: single-flight (`reviewing`), reads each queued chat with `botChatReads(runtime).messagesSince(sessionId, since)`, flags `closed` (`readBotMemorySharing(store, botId).mode === 'none'`) and `outside` (`isAssistantOutsideChat`), builds runs, `takeRun('review')` per run, applies, records an activity line, then stage 2 (feature 10), then `markChatsReviewed`.
- Review runs are tool-free: `src/main/fork-assistant/assistant-outside-preamble.ts`, `assistantOutsidePreamble(bot, launchDirectory, fs, sessionId?, calendar)` returns a one-line preamble when `isReviewRun(sessionId)`; `bot-structured-session-wiring.ts` passes `record.sessionId`. `onCompletion` in `assistant-outside-turns.ts` returns early for `isReviewRun`.
- Nightly trigger, final shape: `src/main/fork-assistant/assistant-review-night.ts`, `assistantReviewTick(runtime, now)` (moved out of `assistant-review.ts` by `3fa8e228098`): window `NIGHT = { from: 3, until: 8 }`, last-run local day kept in fork store kind `assistant.review.lastNight` key `day` (in-memory fallback). Chain: `reviewNow` -> `curateSkills` (feature 15) -> `pruneAssistantRecords`.
- Upstream hook: `src/main/bots/bot-look-around-runtime.ts`, `bindLookAroundToAutomations`, inside the minute tick after the Tidy-up tick: `if (runtime.bots.enabled()) { void import('../fork-assistant/assistant-tick').then(({ assistantTick }) => assistantTick(runtime)) }`. Originally imported `assistant-review` directly; `e303841ccd2` switched it to `assistant-tick`; `a7ee98a5e57` added the `bots.enabled()` gate.
- `src/main/fork-assistant/assistant-tick.ts`, `assistantTick(runtime)`: `assistantReviewTick`, `noticeNewRoutines`, then `assistantRoutineTick` single-flight.
- IPC `forkBots:reviewNow` (returns the lines), preload `reviewNow`, button in `AssistantLimits.tsx` (keys `fork.assistant.review.*`).

**Tests**: `src/main/fork-assistant/assistant-review.test.ts`.

**Commits**: `31b8d6736f2`; tick module and local day `3fa8e228098`; gate `a7ee98a5e57`; run limit `a38b06acfa8`; dedupe `b6004bf9f3f`; undo records `3c8b3d12180`.

Per-commit notes:

- `31b8d6736f2`: added `assistant-review.ts` and its test, the minute-tick hook in `bot-look-around-runtime.ts`, the tool-free preamble for review runs, the `forkBots:reviewNow` IPC and the Review chats now button.

**Removals / upstream behaviour altered**: The bots minute tick now also runs the assistant's work.

**Gotchas**:

- `runPrompt` waited forever before `a38b06acfa8`, which could latch `reviewing` for good. It now races `ASSISTANT_RUN_LIMIT_MS = 4 * 60_000`.
- `3fa8e228098`: "done tonight" used the UTC date while the window used local hours; all keys now use `botMemoryDate(now)` (local). The night is persisted so a restart inside the window does not run the review again.
- `b6004bf9f3f`: appends moved to `src/main/fork-assistant/assistant-review-lines.ts`, `appendLines(path, lines, why)`, which skips lines already present (compared without bullet and leading date) and records `undo.added`. Commit says the move was needed because `assistant-review.ts` "is at its line cap" (max-lines lint).

---

## 9. Findings per bot, capped; markers move only as far as written [A44]

**What**: BOT findings go to `memory/bots/<slug>.md` in the assistant's home, `- <day> (<sort>): <text>`, newest last, capped at `FINDINGS_KEPT = 200` lines. A closed bot's run writes only about that bot, in `memory/bots/closed/`, and writes nothing else (no notes, no MEMORY/USER, no changes).

**Why**: Commit messages `d70a5fcdc02`, `e24a15fdc87`: a closed bot's material must not leak into shared notes.

**How**: `writeFindings(home, run, findings, day)` in `assistant-review.ts` (skips findings whose bot name differs from `run.closedBotName` for closed runs; undo record with `afterHash`). `applyReviewDraft` sets `notes = []` for closed runs; `proposeReviewChanges` iterates `[]` for closed runs. Marker movement (`66c43a8961d`): `markChatsReviewed(chats, runs, written)` moves a chat's marker to the minimum `until` over its runs only when every one of those runs was written; a chat with no lines is read through; unread chats wait; stage-2 failure no longer holds markers.

**Tests**: `assistant-review.test.ts`, `assistant-review-queue.test.ts`.

**Commits**: `d70a5fcdc02`; `e24a15fdc87` (closed run writes only findings); `66c43a8961d` (markers); `b6004bf9f3f` (re-reviewed chat adds lines once, the consequence of held markers).

**Removals / upstream behaviour altered**: None.

**Gotchas**: Held markers mean a chat can be reviewed twice; `appendLines` dedupe is what keeps that idempotent. Findings files are rewritten whole, not deduped.

---

## 10. Review stage 2: proposed changes to other bots [A46]

**What**: For each CHANGE block (a bot's `SOUL.md` or `skill:<name>`), Orca reads the bot's current file, a second tool-free run drafts the whole new file between `BEGIN FILE`/`END FILE`, and Orca proposes it via `bots.fork.proposeSoul` / `bots.fork.proposeSkill`: an ask, or done at once when "always allow" covers it and the run's sort is `yours`. Changes drawn from other bots, schedules or strangers always ask.

**Why**: Commit message; header "Always allow never applies to a change drawn from anything but the owner's own turns (plan 5.3)".

**How**: New `src/main/fork-assistant/assistant-review-changes.ts`: `readTarget`, `changePrompt`, `proposeReviewChanges(run, changes, { draft, runtime })`. Matches bot by lowercased name; summary built with `clipForOwner(change.text, 200)` (`0f085f52546`, previously a silent `slice`); `alwaysAllows({ method, kind: 'change-bot', ... })` then `ownerCall(runtime)(method, params)`, else `queueAsk(...)` and `runtimeAskAnnouncer(runtime)(ask)` when not a repeat. In `reviewNow` the `draft` dependency is `takeRun('review') ? runPrompt(...) : null` (`a38b06acfa8`: stage-2 drafts count against review runs).

**Tests**: `src/main/fork-assistant/assistant-review-changes.test.ts`.

**Commits**: `da5b98aec2e`; `e24a15fdc87`; `a38b06acfa8`; `0f085f52546`.

Per-commit notes:

- `da5b98aec2e`: added `assistant-review-changes.ts` with `proposeReviewChanges` and its test, and called it from `reviewNow` in `assistant-review.ts` after stage one writes.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Relies on area 06's propose methods (`src/main/runtime/rpc/methods/fork-assistant-propose-methods.ts`), whose `replaceFile` now records `afterHash` (feature 17).

---

## 11. Provider check: the draft line [A45]

**What**: The assistant's provider check runs a fourth tiny review on fixed text and passes only if the reply parses as a review draft.

**Why**: Commit message: so a provider that cannot produce the form is caught before the nightly review relies on it.

**How**: `src/main/fork-assistant/assistant-provider-check.ts`, `checkAssistantProvider`: after the tool checks, `runReview(runtime, { key: 'yours', sort: 'yours', lines: [...], ownerWords: [...], until: {} })`, `readReviewDraft(...)`, pushes line "A review draft comes back in a form Orca reads". `a38b06acfa8` made the check's run limit the shared `ASSISTANT_RUN_LIMIT_MS`.

**Tests**: None specific.

**Commits**: `8544555a7f8`; `a38b06acfa8`.

Per-commit notes:

- `8544555a7f8`: added the fourth sample review to `checkAssistantProvider` and exported `runReview` and `readReviewDraft` from `assistant-review.ts` so the check can use them.

**Removals / upstream behaviour altered**: None.

**Gotchas**: The sample run does not take a `reviewRunsPerDay` slot: `runReview` does not call `takeRun`; only `reviewNow` does.

---

## 12. Gather routines: brief, summary, triage, meeting prep [A47]

**What**: Four switches in the assistant's settings: morning brief, end-of-day summary and inbox triage at an hour each (defaults 8, 18, 13), and meeting prep 10-20 minutes before each timed meeting. Orca gathers inputs itself (today's calendar and unread mail `is:unread newer_than:2d` limit 20 on this computer's default Google account, plus waiting asks); a tool-free run writes the result, which goes into the ongoing chat as a status line and, within `takeMessage()`, a banner. Each run takes a `routineRunsPerDay` slot.

**Why**: Header of `assistant-routines.ts`: "A stranger's text in a mail or an invitation never reaches a chat with a shell this way."

**How**:

- New `src/main/fork-assistant/assistant-routines.ts`: `GATHER_ROUTINES`, `RoutineSettings`, fork-store `assistant.routines` (key `settings`) and `ROUTINES_DONE = 'assistant.routines.done'` (keys `<routine>:<local day>` and `prep:<start>:<title>`, value `true` or `{ failedAt }`). `readRoutines`/`writeRoutines`, `gather(now)` (uses `googleApi`, `listCalendarEvents`, `searchGmail`, `waitingAsks`), `due`, `mayRun`, `markRun`, `runRoutine` (prompt says no tools, inputs fenced; `runPrompt`; `writeInChat(..., 'assistant-routine')`; `runtimeBotOwnerNotice(runtime).notify` if `takeMessage()`), `assistantRoutineTick(runtime, now)`.
- `ROUTINE_DEFAULT_HOURS` and `typedHour` in `src/shared/fork-assistant/assistant-asks.ts` (`ca6c41d0d62`).
- IPC `forkBots:readRoutines`/`forkBots:writeRoutines`, preload `readRoutines`/`writeRoutines`; UI `src/renderer/src/components/fork-assistant/AssistantRoutines.tsx` mounted in `BotSettingsRoot.tsx`; keys `fork.assistant.routines.*`.
- Called from `assistantTick` (feature 8).

**Tests**: None dedicated to routines. Reason not recorded.

**Commits**: `e303841ccd2`; `3fa8e228098` (local day; all-day events skipped for prep); `a38b06acfa8` (mark done after the run; a failure is retried after `RETRY_MS` = 15 min); `0e559a1d00b` (`PREP_RETRY_MS` = 3 min so a failed prep retries inside its window); `ca6c41d0d62` (no saved hour shows the default; only a whole hour 0-23 is saved; before, an empty field saved `Number('')` = midnight).

Per-commit notes:

- `ca6c41d0d62`: added `ROUTINE_DEFAULT_HOURS` and `typedHour` to `assistant-asks.ts`, so `AssistantRoutines.tsx` shows the default hour and saves only a whole hour from 0 to 23.

**Removals / upstream behaviour altered**: None.

**Gotchas**: A capped run is marked done (`'capped'` -> `true`); only `'failed'` retries. `0e559a1d00b` notes duplicate runs do not happen because `assistantTick` skips while a routine tick is running.

---

## 13. The follow-up routine [A48]

**What**: A switch under Routines creates (or deletes) an ordinary schedule of the assistant, `Assistant: follow-ups`, weekdays at 10:00, running in a new chat with results to chat. A time run is the owner's own chat, so it has tools under the ask-first list. Its prompt looks for chats waiting on the owner, unanswered bot-to-bot requests, stopped agents and failed schedules, nudges bots, and reports only what needs the owner.

**Why**: Commit message; header of `assistant-follow-ups.ts`.

**How**: New `src/main/fork-assistant/assistant-follow-ups.ts`: `FOLLOW_UPS_NAME`, `FOLLOW_UPS_RRULE = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=10;BYMINUTE=0'`, `FOLLOW_UPS_PROMPT`, fork store `assistant.followUps` key `automationId`, `followUpsOn()`, `setFollowUps(runtime, on)` (uses `runtime.createAutomation` / `runtime.deleteAutomation`). IPC `forkBots:followUpsOn`/`forkBots:setFollowUps`, preload methods, switch in `AssistantRoutines.tsx` (key `fork.assistant.routines.followUps`).

**Tests**: None.

**Commits**: `ee87027833a`; `5f3bba7103a` fixes the English catalog to match the switch copy ("one run a day, not two"), which had failed the localization check.

Per-commit notes:

- `ee87027833a`: added `assistant-follow-ups.ts`, the `followUpsOn`/`setFollowUps` IPC and preload methods, and the follow-up switch in `AssistantRoutines.tsx` with its catalog key.
- `5f3bba7103a`: changed only `fork-en.json`, updating the `fork.assistant.routines.followUps` text to say one run a day so the localization check passes.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Its runs pass through `assertAssistantRoutineRun` (feature 5), so they count against `routineRunsPerDay`. It is announced by feature 14 on creation.

---

## 14. New routines that run the assistant are announced [A49]

**What**: On each tick Orca compares the assistant's schedules with those it knew; a new one is written in the ongoing chat, on the activity list and, within limits, as a banner, saying what it may read and that it runs with tools (or, on an event that isn't the owner's, without). A routine the assistant makes for itself is not blocked (P12); the owner is told.

**Why**: Commit message; header of `assistant-routine-notice.ts`.

**How**: New `src/main/fork-assistant/assistant-routine-notice.ts`: `ROUTINES_KNOWN = 'assistant.routines.known'`, `routineCard(name, rrule, event)`, `noticeNewRoutines(runtime)` (reads `runtime.requireStore().listAutomations?.()`, filters `automation.bot?.botId === assistant.id`; the first pass only seeds the known set and writes key `_started`). Called from `assistantTick`.

**Tests**: None.

**Commits**: `7358ee73f3c`.

Per-commit notes:

- `7358ee73f3c`: added `assistant-routine-notice.ts` with `noticeNewRoutines` and called it from `assistantTick` in `assistant-tick.ts` on every scheduler minute tick.

**Removals / upstream behaviour altered**: None.

**Gotchas**: `pruneAssistantRecords` imports `ROUTINES_KNOWN` to drop entries for deleted automations.

---

## 15. Learn this [A50]

**What**: A "Learn this" button in the assistant's Activity panel sends, as the owner, a fixed message to its ongoing chat asking it to write what they just did as `skills/<short-name>/SKILL.md`, and notes it on the activity list.

**Why**: Commit message.

**How**: New `src/main/fork-assistant/assistant-learn-this.ts`: `LEARN_THIS` text, `learnThis(runtime)` via `runtimeBotChats(runtime).sendToChat(assistantId, LEARN_THIS)`. IPC `forkBots:learnThis`, preload `learnThis`. UI `src/renderer/src/components/fork-assistant/AssistantLearnThis.tsx` (`AssistantLearnThis({ botId })`), mounted in upstream `src/renderer/src/components/bots/BotActivityPanel.tsx`, `BotActivityTab`, between `AssistantAsksSection` and `AssistantActivitySection`. Keys `fork.assistant.learn.*`.

**Tests**: None.

**Commits**: `d20ee0c4db9`; web-client fix `17286434d12`.

Per-commit notes:

- `d20ee0c4db9`: added `assistant-learn-this.ts` and `AssistantLearnThis.tsx`, the `forkBots:learnThis` IPC and preload method, and mounted the button in `BotActivityPanel.tsx`.

**Removals / upstream behaviour altered**: `BotActivityPanel.tsx` (upstream) gains one child.

**Gotchas**: The component renders nothing for non-assistant bots.

---

## 16. Skill use counts and the curator [A51]

**What**: Each finished turn of the assistant's own (non-outside) chats counts which of its skills it used (Claude's `Skill` tool, or any tool input naming `skills/<name>/SKILL.md`). After the nightly review, a skill unused for 60 days (by last use, else by `SKILL.md` mtime) is moved to `skills/.archive`, never deleted, with an activity line.

**Why**: Commit message; header of `assistant-skill-curator.ts`.

**How**: New `src/main/fork-assistant/assistant-skill-curator.ts`: fork store `assistant.skillUse` (key lowercased name, `{ count, lastUsed }`), `UNUSED_DAYS = 60`, `skillsUsed(items)`, `countSkillUse(names)`, `lastUsed(name)`, `archivePath` (uses `<name>.<now>` when `.archive/<name>` exists), `curateSkills(home)`. Hook in `assistant-outside-turns.ts` `onCompletion`: for a non-outside chat whose `forkBotOfSession(sessionId)?.botId === assistantId`, read the last 30 minutes and `countSkillUse(skillsUsed(...))`. Called from `assistantReviewTick`.

**Tests**: `src/main/fork-assistant/assistant-skill-curator.test.ts`.

**Commits**: `b83810f08c9`; `a01431f6021` (any folder name, case-insensitive; a name clash archives beside it; one failure skips only that skill).

Per-commit notes:

- `b83810f08c9`: added `assistant-skill-curator.ts` and its test, counted skill use in `onCompletion` of `assistant-outside-turns.ts`, and called `curateSkills` after the nightly review in `assistant-review.ts`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Before `a01431f6021` a folder like `Morning_Brief` was never counted and got archived.

---

## 17. Search across bot memory [A52]

**What**: `orca bot memory search --query <text> [--json]` matches lines in `MEMORY.md` and `memory/*.md` of every bot the caller may read, up to 100 lines of up to 300 chars. The owner, the assistant and each bot itself read a bot whole; other bots see only `MEMORY.md` lines not written for someone else.

**Why**: Commit message: "A plain text search that works on every provider, in place of a new source for Orca's search index."

**How**: New `src/main/fork-assistant/assistant-memory-search.ts`, `searchBotMemory(bots, homeOf, query, fs)`, `MEMORY_SEARCH_LIMIT = 100`, filters lines containing `BOT_MEMORY_SOURCE_SEPARATOR` for non-whole reads. RPC `bots.fork.searchMemory` in `src/main/runtime/rpc/methods/fork-bots-memory-methods.ts` (permission `workspace`, params `ForkSearchMemory` = `{ query: string 2..200 }` in `src/shared/fork-assistant/assistant-propose-params.ts`; `forkReadsBot(context)` filter). Read guard entry `'bots.fork.searchMemory': { kind: 'in-handler' }` in `assistant-read-guard.ts` `BOT_DATA_READS`. CLI: `bot memory search` handler in `src/cli/fork-bots/bot-memory-read.ts`, spec in `bot-file-spec.ts`, key added to the `bot-file` group in `src/cli/bots/bot-handler-groups.ts`. Regenerated `src/shared/rpc-contract/rpc-params-catalog.generated.ts`.

**Tests**: `src/main/fork-assistant/assistant-memory-search.test.ts`.

**Commits**: `cff14888460`. The `whole` per-bot flag on `main` came from `37eb8c4c856` (another area, "memory search shares only what a bot's memory read shares").

Per-commit notes:

- `cff14888460`: added `assistant-memory-search.ts` and its test, the `bots.fork.searchMemory` RPC with `ForkSearchMemory` params, its read-guard entry, and the `bot memory search` CLI handler and spec.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Regenerate the RPC params catalog after adding the method.

---

## 18. Provenance fixes for outside chats and Google events

**What**: (a) The mail target of an approved outside reply comes from Orca's host-written delivery record, not the message text. (b) Mail counts as the owner's own only with Gmail's `SENT` label plus the existing sender check; a meeting is the owner's by organizer email, not display name. (c) Self-sent mail (`SENT`+`INBOX`) reaches only the assistant's Gmail rules; every other rule ignores sent mail as upstream did.

**Why**: Commit messages: (a) "a sender writing `orchestration reply --id X --from Y` redirected the approved reply"; (b) "Mail counted as the owner's on a DMARC pass, which any sender allowed on the owner's domain gets"; (c) letting SENT+INBOX through "made the owner's self-CC'd, BCC'd and list-echoed outgoing mail start ordinary Gmail automations on every bot", and self-mail has no DMARC result.

**How**:

- `assistant-outside-turns.ts`: `DeliveredMail`, `lastDeliveredMail(items)` using upstream `orchestrationMailNotice(item.body.from)`; `replyRoute(sessionId, mail)`; `actOnOutsideForm(..., mail: DeliveredMail | null)` (`09033517262`).
- `assistant-event-owner.ts`: `mailIsOwnersOwn` requires `mail.labelIds.includes('SENT')`; `eventIsOwners` compares `event.actorId` (calendar) with the account (`ed84cf5cb0c`).
- Upstream Google files: `google-calendar-changes.ts` `UpcomingEvent.organizerEmail`; `google-trigger-match.ts` `calendarRunEvent` sets `actorId`; `google-gmail-changes.ts` `ignoredMail(labelIds)` lets `SENT` through only with `INBOX` and `newMailOf` sets `senderVerified` true for `SENT` (`1f72c58dc36`); `google-trigger-match.ts` new `sentMailReaches(target, mail)` and `gmailRuleMatches(rule, mail, labelIds, target?)`; `google-trigger-checker.ts` passes `target`.

**Tests**: `src/main/fork-assistant/assistant-event-owner.test.ts`.

**Commits**: `09033517262`, `ed84cf5cb0c`, `1f72c58dc36` (corrects the over-broad SENT pass-through from `ed84cf5cb0c`).

**Removals / upstream behaviour altered**: Upstream ignored all `SENT` mail in the Gmail watcher; now `SENT`+`INBOX` mail is fetched but matches only the assistant's rules for mail to self alone. Known limit (PR #13): Gmail `from=` rules on ordinary bots don't see self-sent mail.

**Gotchas**: `google-gmail-changes.ts`, `google-trigger-match.ts`, `google-trigger-checker.ts` are upstream files; keep the edits small and marked "Fork".

---

## 19. Undo takes back only what its line changed

**What**: Activity-list undo removes only appended lines for append records, and restores a whole-file snapshot only while the file still hashes to what the line left; a read failure other than "does not exist" refuses instead of deleting.

**Why**: Commit `3c8b3d12180`: undo "could delete a file the line never made".

**How**: `src/main/fork-assistant/assistant-activity.ts`: `readFileBefore(path)` (null only on `isDefinitiveAbsence`), `textHash` (sha256), `undoneText(undo, current)`, `undoActivity` uses them. `AssistantActivity.undo` in `assistant-asks.ts` gains `added?` and `afterHash?`. Writers: `appendLines` (`added`), `writeFindings`/skill writes in `assistant-review.ts` and `replaceFile` in `fork-assistant-propose-methods.ts` (`afterHash`).

**Tests**: `src/main/fork-assistant/assistant-activity.test.ts`.

**Commits**: `3c8b3d12180`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Any new writer that records undo must set `added` or `afterHash`, or undo refuses.

---

## 20. Smaller fixes in this area

| Commit        | Fix                                                                                                                                                                                                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `17286434d12` | Web client: `window.api.forkBots` is an always-truthy fallback proxy that answers `undefined`, so `?.` did not short-circuit. `AssistantAlwaysAllow.tsx`, `AssistantLearnThis.tsx`, `AssistantLimits.tsx`, `AssistantRoutines.tsx` treat `undefined` as nothing saved / "use the Orca window" (catalog key added). |
| `12f98b7639b` | Nightly prune drops unused tool passes; full description in section 21.                                                                                                                                                                                                                                            |
| `970bf477885` | Changed-code gate fixes; full description in section 22.                                                                                                                                                                                                                                                           |

---

## 21. The nightly prune drops approved tool calls never made again

**What**: When the owner approves a held relay tool call, the assistant gets a one-time pass valid for 30 minutes. Passes the assistant never used no longer stay in the fork store for good: the nightly record prune deletes any pass older than its window.

**Why**: Commit `12f98b7639b`: "a pass the assistant never used stayed in the fork store for good". The same message records a known limit left as is: the approval note still goes to the Home chat, because the relay does not learn which chat made the call.

**How**:

- `src/main/fork-assistant/assistant-tool-hold.ts`: the private constant `PASS` became exported `TOOL_PASS = 'assistant.toolPass'` (fork-store record kind; key = `askFingerprint(RELAY_TOOL_CALL, params)`, value = approval time in ms). `TOOL_PASS_MS = 30 * 60_000` was already exported. Written by the `RELAY_TOOL_CALL` rule's `run` in `TOOL_ASK_RULES`.
- `src/main/fork-assistant/assistant-record-pruning.ts` `pruneAssistantRecords(store, liveSessions, now, ...)`: adds `store.prune(TOOL_PASS, ({ value }) => typeof value === 'number' && now - value < TOOL_PASS_MS)` (keeps only fresh numeric passes); the header comment lists the new record kind.
- Final shape on `main`: the pass check in `assistant-tool-hold.ts` was later renamed `takePass` -> `hasFreshPass` (deletes stale passes, and `answerHeldToolCall` deletes used ones for whole batches) by `408e92013ad` (area-wide audit fix, not in this area's list); the prune line is unchanged.

**Tests**: `src/main/fork-assistant/assistant-record-pruning.test.ts` writes a `fresh` pass (`NOW - 60_000`) and an `expired` one (`NOW - DAY`) and expects only `fresh` to remain.

**Commits**: `12f98b7639b`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: `pruneAssistantRecords` (area 01, `56b1ca6d6fd`) and the relay tool hold (area 06, F1) must exist first. Importing from `assistant-tool-hold.ts` into the pruning module adds a dependency edge; watch for `import/no-cycle` if the tool hold ever imports pruning.

---

## 22. Satisfy the changed-code gate on the review fixes

**What**: No behaviour change. Two functions written in this area's review fixes were reshaped so the changed-code quality gate passes.

**Why**: The gate is `config/scripts/preflight/changed-checks/check-changed-code-quality.mjs` (`pnpm check:code-quality:changed`; CI step `changed-code-quality` in `.github/workflows/pr.yml`). It runs the oxlint scans in `OXLINT_SCANS` (including the anti-slop JS plugins and `config/oxlint-code-quality-casting.json`) plus ast-grep and fails on findings that touch added lines. Rules met here: `anti-slop/no-reflect-get` (error in `config/oxlint-anti-slop.json`) and `typescript/consistent-type-assertions` (no `as` casts without a `SAFETY:` suppression). Why those rules exist: Reason not recorded.

**How** (commit `970bf477885`):

- `src/main/fork-assistant/assistant-ask-hold.ts` `takesBotId(method)`: was `Reflect.get(schema, 'shape')` plus object checks; now imports `ZodObject` from `zod` and returns `schema instanceof ZodObject && 'botId' in schema.shape`, where `schema` is looked up in `RPC_PARAMS_BY_METHOD` (`src/shared/rpc-contract/rpc-params-catalog.generated`).
- `src/main/fork-assistant/assistant-tool-hold.ts` `metaArgsOf`: the named call was found with `entries.find(...)` and read as `named[1] as string`; it became a `flatMap` yielding `{ key, name }` so no cast is needed.
- Final shape on `main`: `takesBotId` is as above. `metaArgsOf` was later rewritten by `408e92013ad` (it now collects names into a `string[]` and sets `opaque`); the cast-free form survives, the `flatMap` does not.

**Tests**: None added; existing hold tests unchanged.

**Commits**: `970bf477885`.

Per-commit notes:

- `970bf477885`: rewrote `takesBotId` in `assistant-ask-hold.ts` to use `ZodObject` and `metaArgsOf` in `assistant-tool-hold.ts` to drop a string cast, with no behaviour change.

**Removals / upstream behaviour altered**: None.

**Gotchas**: `zod`'s `ZodObject` import must be the same `zod` instance the generated catalog uses, or `instanceof` is false and every command looks as if it takes no `botId`.

---

## Replay order

1. Features 1-4 (reads, search, CLI, USER.md), independent of each other.
2. Feature 5 (limits), needed by everything unprompted.
3. Features 6-11 in order (queue, excerpts, stage 1 with `runPrompt` and the tick hook, findings, stage 2, provider check).
4. Features 12-14 (routines need `runPrompt` and `assistant-tick.ts`).
5. Features 15-17.
6. Fix commits 18-22; `pruneAssistantRecords` (area 01, `56b1ca6d6fd`) must exist before `12f98b7639b`.

Upstream hot spots touched: `bot-look-around-runtime.ts` (tick), `bot-structured-session-wiring.ts`, `bot-preamble.ts`, `bot-automation-launch.ts`, `bot-automation-sessions.ts`, `bot-memory-tidy-up-runtime.ts`, `history/ai-vault.ts`, `cli/specs/project.ts`, `cli/dispatch/handler-group-manifest.ts`, `cli/bots/bot-handler-groups.ts`, `BotActivityPanel.tsx`, `BotSettingsRoot.tsx`, the three Google trigger files.

## Coverage

36 of 36 commits for this section referenced, each on a prose line in its feature section (checked by script against the Appendix A rows for this section). `12f98b7639b` and `970bf477885`, once only rows in the section 20 table, now have their own sections 21 and 22 with a **What** paragraph.

## Unverified

- Per-commit notes rely on each commit's message and changed-file list (`--name-status`), not on reading diff bodies.
- Contents of the test files were not read line by line; test coverage claims are from file names and commit stats.
- The UI internals of `AssistantLimits.tsx` and `AssistantRoutines.tsx` beyond the catalog keys and exported components were not read.
- Section 22 gotcha about a single `zod` instance is reasoning from `instanceof`, not a tested failure. Which exact lint finding each `970bf477885` change cleared is inferred from the rules in `config/`, not from a gate log.
- The assistant design plan referenced as "Plan N.N" in comments was not found in `docs/`.
