# Unverified items (all sections)

Collected mechanically from each section file's `## Unverified` part, unedited. The whole-bible list is in the entry document, section 8.

## [01: Fork foundation (fork catalog, commit-id check, fork store)](01-foundation-fork-store.md)

- The PR numbers that carried these commits were not looked up.
- I did not run any of the verify commands listed above.

## [02. Bots sidebar and chats](02-bots-sidebar-chats.md)

- The "plan" and "decision" numbers (for example, decision 25) cited in comments refer to a planning document that is not in the repo; I could not read it.
- Visual details of B07 (20 px picture, guide-line geometry) are taken from the commit message and were not re-measured in the code.
- The exact bold condition changed by B10 in `BotSidebarChats.tsx` was not re-read line by line.

## [03. Bot callers, project settings, hierarchy and handovers](03-bots-callers-projects-handover.md)

- "plan N.N" and "decision N" refer to a planning document that is not in the repo. Their content was not read.
- The "host-list render ratchet" that forced `154fd791d97` was not located by file name.
- The CLI handler body in `src/cli/fork-bots/bot-file.ts` and the wiring in `bot-handler-groups.ts` for `bot file` were not read line by line.
- That fork-store records carrying `projectId` follow project id changes is taken from the B21 commit message and the fork-store area; it was not re-verified here.
- The exact re-check placement in `bot-request-send.ts` (the comment near line 262) was not traced in full.

## [04. Bots: agent config, memory sharing and fencing](04-bots-agent-config-memory-fencing.md)

- The plan/decision numbers (plan 5.x, 9.x, decisions 12, 20, 21, 26, 27, 28) are quoted from commit messages and code comments; the plan document itself was not found in `docs/` and was not read.
- Test coverage for features 2, 12 and 13 was found by filename grep only; individual test cases were not read.
- The exact edit of db03aa3846e was inferred from commit messages plus the current call sites (`bots.ts`, `bot-structured-session-wiring.ts`, `dispatcher.ts`); its diff was not read. Per-commit notes for the other fix commits come from commit messages and `--stat`; the diffs of `e08d8461929`, `5281ec57643` and `0d38abac485` were read.
- PR numbers for these commits were not looked up (`gh` not queried).

## [05. Pairing owner-confirmation and the assistant core (Willy)](05-pairing-and-assistant-core.md)

- The design document behind "Decision 33/35/36/40" and "Plan N.N" is not in the repo; reasons above come from code comments and commit bodies only.
- Exact upstream lines replaced in `bot-groups.ts`, `google.ts`, `bots-google-setup*.ts`, `bots-tools-host-mcp.ts`, `worker-approval-access.ts` and `bot-typed-in-orca.ts` were taken from the A03 commit stat and greps for `isOwnerRpcCaller`/`deviceTypedAsOwner`, not read line by line.
- Which upstream test file holds the `SidebarBotsEmptyState` case (e93f8f4dad1) was not located.

## [06. The assistant asks first: policy, holds and hardening](06-assistant-asks-safety.md)

- F16-F22: the claim that no tests were added comes from each commit's `--stat`; whether later tests cover those paths was not checked. The 280-420 px layout check in F18 is quoted from the commit message, not repeated. Which lint finding each F22 change cleared is inferred from the rules in `config/`, not from a gate log.

- No dedicated test file for `fork-assistant-propose-methods.ts` or `assistant-provider-check.ts` was found; coverage of them by other tests was not checked.
- `assistant-ask-schedule.test.ts` (added in `e6834d2f48c`) is absent on `main`; its merge into `assistant-ask-another-bot.test.ts` is inferred from the files list (`MR` status), not confirmed by diff.
- Per-commit line stats were not read (partial-clone blob fetch timed out); per-commit notes rely on each commit's message and changed-file list (`--name-status`), not on reading the diff bodies.

## [07. Assistant: reading every bot, the nightly review, routines and skills](07-assistant-review-routines.md)

- Per-commit notes rely on each commit's message and changed-file list (`--name-status`), not on reading diff bodies.
- Contents of the test files were not read line by line; test coverage claims are from file names and commit stats.
- The UI internals of `AssistantLimits.tsx` and `AssistantRoutines.tsx` beyond the catalog keys and exported components were not read.
- Section 22 gotcha about a single `zod` instance is reasoning from `instanceof`, not a tested failure. Which exact lint finding each `970bf477885` change cleared is inferred from the rules in `config/`, not from a gate log.
- The assistant design plan referenced as "Plan N.N" in comments was not found in `docs/`.

## [08. Desktop and shared chat/bot UX (Dec 3-6)](08-desktop-chat-ux.md)

- `d02a18cf980`: exact styling props on `SidebarSectionHeader.tsx` not read.
- Which mobile files belong only to area 09 vs shared contract was judged from paths, not cross-checked with
  the area 09 writer.
- `runWithFinally` (named in `48d43fd9984`) is used in the renderer (for example
  `GoogleAccountsChoice.tsx`); its defining module was not traced.
- §18: the commit subject names Copy on messages, but no desktop Copy change was found in `4edcfec3fc8`'s
  desktop files; whether Copy already existed upstream or is phone-only was not checked.
- §7, §8, §11, §15, §18 behaviour details were drafted by a reading pass over the code at `main`; constants and
  timeouts were spot-checked (`MAX_NL_COMMAND_LENGTH`, `FINISH_REVIEW_TIMEOUT_MS`, `SUGGESTED_REPLY_TIMEOUT_MS`,
  `MAX_TRACKED_SESSIONS`, `INSTALLED_AGENTS_TTL_MS`, `MAX_CHAT_RECORDS`, `MAX_EARLIER_ROWS`,
  `REWIND_IN_NEW_RECORD_TIMEOUT_MS`), not every clause re-read line by line.

## [09. Mobile app](09-mobile-app.md)

- The task brief attributed suggested replies to `03536431957` / `e2f7d99fb1e` / `633637ad771`. `git log` on `main` shows the `suggested-replies/*` files, `ComputerChatSection.tsx` and `mobile-structured-subscribe-asks.ts` come from `3f9a7b6d5d4` and `643ced5a836` instead, so §23 cites those.
- PR numbers for §16-§25 were taken from area 08's summary (PR #19, #20), not checked with `gh`.
- `adeb26c56e8` is an upstream author's commit (PR #54977) that is not an ancestor of the pinned `upstream/main`. How it reached `main` (cherry-pick or later upstream merge) was not checked.

- Behaviour on a real iPhone Duo, iPhone or tablet. The PRs state that these were not device-tested (Android emulator only).
- The handlers for the `bots.fork.set*` settings methods and `ui.setWorkspaceNotificationMuted` were not read here. Only their allowlist entries were checked; the handlers are documented in other areas.

## [10. Usage, artifacts and worker chats](10-usage-artifacts-worker-chats.md)

- The exact DSH platform wallet endpoint path in `dsh-usage-fetcher.ts` beyond the origin `https://platform.deepseek.com` was not read.
- That Muse usage behaviour is unchanged after `service-standalone-usage-fetch.ts` replaced `service-muse-usage-fetch.ts` (no test seen for it).
- Why the fork cherry-picked the five upstream PRs ahead of a merge.

## [11. Audit and security fixes](11-audit-and-security-fixes.md)

- The mapping from the 59 derived rows to the auditor's 54 items, and the severity of each item. The audit report is not in the repo and no PR records it.
- Rows 26 and 27 have no tests. Row 27's reason is not recorded.
- Rows 1-59 were described from the diff, the test titles and the identifiers I read. I did not open every rewritten function body in full. That applies to the internals of rows 21 (`assistant-tool-hold.ts`), 35 (shipit lock), 36 (atomic publication) and 42 (diagnostics). The named identifiers in those rows were seen in the diff.
- I did not check whether each new test passes at `main`.

## [12. Mascots and avatars: fuzzy sea creatures, Willy's picture, host-drawn Slack icons](12-mascots-avatars.md)

- Pixel sizes of the WebP portraits/rims (512/256 desktop, 256 mobile) are from the `d0f7aac79d9` commit body, not
  measured.
- That share/package/proposal readers get legacy ids only via `parseBotAvatar` (not separately confirmed per file).
- Names of the individual sea creatures (only F16 "Fuzzy Orca" is named in commits) are not recorded.

## [13. Clickable Needs you cards (Chat and Items, desktop and phone)](13-needs-you-cards.md)

- Exact JSON parent path of the `goAhead` / `holdOff` i18n keys.
- That older clients without `questionEventId` keep upstream behaviour (read from the condition, not tested).
- Per-file roles of `MobileBotItemsTab.tsx`, `MobileBotItemAskCard.tsx`, `MobileSessionSurface.tsx` beyond "wired".

## [14. Willy owner authority (owner-chat parity with bots)](14-willy-owner-authority.md)

- The full `ASK_FIRST_COMMANDS` rule for `bots.takeOver`: not read.
- Whether any older reader of `commandReceiptResultSchema` (a strict object) exists that would reject the new `ownerInputFingerprint` field.
- The detailed renderer changes in `NewBotDialog.tsx`, `BotRunsOnPicker.tsx` and `bot-create-hosts.ts`, and the mobile sheet and picker diffs. They are summarised from the stat and the props removed in the card, not line-read.
- Why each change was made, beyond code comments and test names: none of these commits has a PR or a commit body.

## [15: Build, packaging, CI, dependency overrides, branding, ratchets](15-build-ci-packaging-ratchets.md)

- PR numbers for these commits were not looked up.
- Whether `tray-dev-badge.ts` has a unit test was not checked.
- None of the listed verify commands were run.
- The reason for the blue background, the node-gyp Makefile fix, the iOS audio reset and the `48a1eb4eaf3` test changes is not recorded beyond the commit subjects.
- The config table's commit column comes from `git log e3dcf67900e..main -- <path>`; per-commit diffs of `408e92013ad`, `0a46cc106ae`, `a592d9bf56b` and `9b159ad661e` for the baseline files were not read one by one, only the net diff.

## [16. In flight: work not in `main`](16-in-flight-not-in-main.md)

- Hunks were read line by line only for `d9680a9b334` (`bot-structured-session-wiring.ts`, `structured-agent-session-launch-permission.ts`, `rpc-call-context.ts`). Every other branch summary comes from commit messages, `--stat` and branch docs.
- What the uncommitted work in `111-willy-owner-authority`, `114-chat-owner-turn` and `upstream-sync-20261213` is for. Only clean or dirty state was recorded.
- Whether every hunk of `stash@{0}` actually landed in PR #15.
- The slop-killer CI check "not found" result carries over from the earlier inventory. The `-G'slop_scan|slop_ast'` re-check across all refs had not finished when this was written. Whether the check exists outside this repository was not checked.
- Commit totals on the sync branch (5302 commits, 3436 checkpoints, 50 applied) come from its ledger and were not recomputed at the snapshot.

## [17. Merges and upstream sync](17-merges-and-upstream-sync.md)

- What the retained fork behaviour is for each skipped checkpoint on `sync/upstream-20261213`, apart from what is quoted above. The 98k-line ledger was read only at its head and in the `CP0028` commit.

