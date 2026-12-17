# 16. In flight: work not in `main`

## Snapshot

Everything in this section comes from one read-only snapshot of `B:/orca`, taken at **2026-12-15 10:18:54 UTC** (`date -u`). It was measured against local `main` at `223b48c0bf4`. These commands ran once, at the start:

- `git for-each-ref refs/heads refs/remotes/origin/loadxf --format='%(refname:short) %(objectname:short=11)'`
- `git worktree list --porcelain` and `git stash list`
- `git rev-list --count main..<b>` (ahead) and `git rev-list --count <b>..main` (behind) for every branch

Branches under active work keep moving after the snapshot: `111-willy-owner-authority`, the `114-*` stack, `willy-get-status-sweeps` and the upstream sync (`sync/upstream-20261213`). Tips and counts below are correct **as of the snapshot only**. Re-run the commands above before you act on any of them. `fork-bible-115` is the branch that carries this bible, so its own tip also moves.

A branch that is not an ancestor of `main` is **not shipped**. A replayer who rebuilds Orca Blue from `main` does not get any of it. Worktree state is shown only as clean or dirty, from `git -C <path> status --porcelain`.

Summary:

- 14 local `loadxf/*` branches and the 3 `origin/loadxf/*` refs have 0 commits ahead of `main`. One of the 14, `fix-win-codex-config-warning`, never had any commits.
- 18 local `loadxf/*` branches carry commits that are not in `main`, plus `sync/upstream-20261213`. One of the 18 is `fork-bible-115` (this doc).
- These worktrees were dirty: `111-willy-owner-authority`, `114-chat-owner-turn`, `fork-bible-115` (this doc), `upstream-sync-20261213`, and the main checkout (only `?? .orca/`, the worktree folder).
- There is one stash.
- No `origin/sync/*` ref exists. The only `origin/loadxf/*` refs are the three `mobile-*` branches, and all three are merged.

## Inventory

| Branch                                     | Tip           | Ahead | Behind | Worktree                                                                                       | State                                                  | Tree                 |
| ------------------------------------------ | ------------- | ----- | ------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------ | -------------------- |
| `loadxf/108-chat-tab-close`                | `3ed7a04f146` | 3     | 0      | `B:/orca/.orca/worktrees/orca/108-chat-tab-close`                                              | unmerged                                               | clean                |
| `loadxf/111-willy-owner-authority`         | `c4c0bce5797` | 12    | 0      | `B:/orca/.orca/worktrees/orca/111-willy-owner-authority`                                       | unmerged, active                                       | **dirty**            |
| `loadxf/114-turn-review`                   | `04de5b85bb4` | 5     | 0      | `.../114-turn-review`                                                                          | unmerged, ancestor of 114-approval-review              | clean                |
| `loadxf/114-approval-review`               | `84ad81056cd` | 13    | 0      | `.../114-approval-review`                                                                      | unmerged, ancestor of 114-chat-owner-turn              | clean                |
| `loadxf/114-chat-owner-turn`               | `b9823bcc40e` | 14    | 0      | `.../114-chat-owner-turn`                                                                      | unmerged, top of the 114 stack, active                 | **dirty**            |
| `loadxf/114-inline-approvals`              | `4bb507fbb85` | 2     | 0      | `.../114-inline-approvals`                                                                     | unmerged, patch-equivalent copy in 114-approval-review | clean                |
| `loadxf/114-approval-activity`             | `c7214efb473` | 1     | 0      | `.../114-approval-activity`                                                                    | unmerged, patch-equivalent copy in 114-approval-review | clean                |
| `loadxf/114-chat-excerpts`                 | `3af64e623f9` | 1     | 0      | `.../114-chat-excerpts`                                                                        | unmerged, patch-equivalent to `0cf62fe7e38`            | clean                |
| `loadxf/fork-bible-115`                    | `dd9b40d0926` | 1     | 0      | `.../fork-bible-115`                                                                           | unmerged, carries this bible                           | dirty (this rewrite) |
| `loadxf/willy-get-status-sweeps`           | `d023dda5cee` | 10    | 23     | `.../willy-get-status-sweeps`                                                                  | unmerged, active                                       | clean                |
| `loadxf/fix-chat-row-overlap`              | `565c2aaf167` | 3     | 23     | `C:/Users/justi/orca/workspaces/orca/fix-chat-row-overlap`                                     | unmerged                                               | clean                |
| `loadxf/review-navigation-94`              | `f76e3ffe988` | 2     | 23     | `C:/.../review-navigation-94`                                                                  | unmerged, ancestor of local-orca-task-workspace        | clean                |
| `loadxf/local-orca-task-workspace`         | `bc0432181c7` | 4     | 23     | `C:/.../kelpie`                                                                                | unmerged                                               | clean                |
| `loadxf/review-project-room-picker-95`     | `b1c9fb3f849` | 1     | 0      | `C:/.../review-project-room-picker-95`                                                         | unmerged, same tip as -96                              | clean                |
| `loadxf/review-project-room-add-bots-96`   | `b1c9fb3f849` | 1     | 0      | `C:/.../review-project-room-add-bots-96`                                                       | unmerged, ancestor of project-room-add-bots            | clean                |
| `loadxf/project-room-add-bots`             | `18748743baa` | 2     | 0      | `C:/.../project-room-add-bots`                                                                 | unmerged                                               | clean                |
| `loadxf/review-soul-approval-90`           | `55c40294dbf` | 1     | 0      | `C:/.../review-soul-approval-90` (a **detached HEAD** at `ec142199855`, not at the branch tip) | unmerged, ancestor of soul-approval-card-89            | clean                |
| `loadxf/soul-approval-card-89`             | `3b023dbefd6` | 4     | 0      | `C:/.../soul-approval-card-89`                                                                 | unmerged                                               | clean                |
| `sync/upstream-20261213`                   | `e1e64860c9b` | 116   | 23     | `C:/.../upstream-sync-20261213`                                                                | unmerged, active                                       | **dirty**            |
| `main`                                     | `223b48c0bf4` | 0     | 0      | `B:/orca`                                                                                      | reference                                              | only `?? .orca/`     |
| `loadxf/bot-fencing-willy-combined-76`     | `223b48c0bf4` | 0     | 0      | `C:/.../bot-fencing-willy-combined-76`                                                         | merged (tip = `main`)                                  | clean                |
| `loadxf/bot-memory-fencing-72`             | `5c9345c399a` | 0     | 7      | `C:/.../bot-memory-fencing-72`                                                                 | merged                                                 | clean                |
| `loadxf/willy-owner-chat-parity`           | `69bb0a50cd0` | 0     | 6      | `C:/.../willy-owner-chat-parity`                                                               | merged                                                 | clean                |
| `loadxf/native-avatar-compatibility-61`    | `af224dde013` | 0     | 11     | `C:/.../native-avatar-compatibility-61`                                                        | merged                                                 | clean                |
| `loadxf/fix-win-codex-config-warning`      | `50ddd4a950e` | 0     | 23     | `B:/orca/.orca/worktrees/orca/fix-win-codex-config-warning`                                    | **empty, unstarted** (see below)                       | clean                |
| `loadxf/recents-avatars-willy-f16`         | `29a686ea7dd` | 0     | 25     | `C:/.../recents-avatars-willy-f16`                                                             | merged                                                 | clean                |
| `loadxf/integrate-50-51-54`                | `bd0d7b597b5` | 0     | 35     | `C:/.../integrate-50-51-54`                                                                    | merged (same tip as pre-sync-test-ratchets)            | clean                |
| `loadxf/pre-sync-test-ratchets`            | `bd0d7b597b5` | 0     | 35     | `C:/.../pre-sync-test-ratchets`                                                                | merged                                                 | clean                |
| `loadxf/needs-me-cards`                    | `9d48fef984f` | 0     | 42     | `C:/.../needs-me-cards`                                                                        | merged                                                 | clean                |
| `loadxf/fuzzy-sea-creature-avatars`        | `31097d1ea13` | 0     | 43     | `C:/.../fuzzy-sea-creature-avatars`                                                            | merged                                                 | clean                |
| `loadxf/willy-fas-03-avatar`               | `0f42e26b049` | 0     | 45     | `C:/.../willy-fas-03-avatar`                                                                   | merged                                                 | clean                |
| `loadxf/mobile-round-dec06b` (+ `origin/`) | `8956ba1f300` | 0     | 47     | none                                                                                           | merged (PR #20)                                        | n/a                  |
| `loadxf/mobile-audit-dec06` (+ `origin/`)  | `64fc8962adc` | 0     | 62     | none                                                                                           | merged (PR #19)                                        | n/a                  |
| `loadxf/mobile-fixes-dec05` (+ `origin/`)  | `0a46cc106ae` | 0     | 84     | none                                                                                           | merged (PR #18)                                        | n/a                  |

`C:/...` stands for `C:/Users/justi/orca/workspaces/orca`. A worktree at `C:/Users/justi/scratch-replay-115` appeared after the snapshot. It is not in the snapshot's `git worktree list`, so it is not covered here.

### Bases

Two bases matter:

- **`e3dcf67900e`** (2026-12-01) is the upstream commit last merged into `main`. It is the fork point used everywhere else in this bible.
- **`50ddd4a950e`** is `origin/main` of `loadxf/orca` as it stood 23 commits ago. It is `git merge-base main sync/upstream-20261213`, the sync ledger's "fork base B".

The branches that are 23 behind `main` (`fix-chat-row-overlap`, `review-navigation-94`, `local-orca-task-workspace`, `willy-get-status-sweeps` and the sync branch) fork from `50ddd4a950e`. They lack the avatar, fencing and Willy-parity merges that came later (`c2348adc283`, `80b58afa958`, `2581f86fa68`, `223b48c0bf4`). Branches that are 0 behind start from the current `main`.

### `loadxf/fix-win-codex-config-warning` is empty

`git reflog show loadxf/fix-win-codex-config-warning` has a single entry: `branch: Created from refs/remotes/origin/main` at `2026-12-14 22:16:28 -0600` (2026-12-15 04:16 UTC). The branch points at `50ddd4a950e`. It has 0 commits of its own, its worktree is clean, and it has never been merged, because it never had anything to merge.

The branch shares its tip with the sync base only because both were cut from the same `origin/main`. It is **not** the sync base and was not reused as one.

No fork-side Windows Codex config warning fix exists anywhere in `B:/orca`. `git log --all -i --grep='config warning'` finds only upstream commits. One of them is `e3834cc22b4` "fix(codex): show the startup config warning once in native chat (#46103)". It is already an ancestor of `e3dcf67900e`, so it is stock behaviour, and it is not Windows-specific.

## Stash

`stash@{0}`, "On main: pre-merge working tree (carried into PR #15)", is commit `82256a82995`, made 2026-12-03 23:30 -0600. `git stash show --stat` reports 29 files (+213/-133). It holds an uncommitted working tree from just before the merge, and its message says the work was carried into PR #15:

- Mobile: `README.md`, `app.config.js`, `app.json`, a `react-native-libsodium@1.7.0` patch with its lockfile, app-update sources, the chat-session actions sheet, `mobile-fork-chat-actions.ts`, mobile `en.json` and `mobile-theme.ts`.
- Desktop renderer: `ChatFinishPill.tsx`, `ForkHandoffBotDialog.tsx`, `ForkSwitchModelDialog.tsx` and `web/main.tsx`. Two strings are removed from all 11 locale files and from `en-runtime-required.json`.
- Shared: `fork-chat-actions.ts` and `fork-finish-chat.test.ts`.

Whether every hunk actually reached PR #15 was not checked line by line (see Unverified). Treat the stash as a historical record, not pending work.

## Stacking

```
main (223b48c0bf4)
├── 114-turn-review (5, 04de5b85bb4)
│     └── 114-approval-review (+8 = 13, 84ad81056cd)
│           └── 114-chat-owner-turn (+1 = 14, b9823bcc40e)
├── 114-inline-approvals (2)    re-applied inside 114-approval-review as e1b44f3f6e3, d325de1edaa
├── 114-approval-activity (1)   re-applied as edf166ab4cc
├── 114-chat-excerpts (1)       same patch as 0cf62fe7e38 in 114-turn-review
├── 111-willy-owner-authority (12)
├── 108-chat-tab-close (3)
├── fork-bible-115 (1, dd9b40d0926)
├── review-project-room-picker-95 = review-project-room-add-bots-96 (b1c9fb3f849)
│     └── project-room-add-bots (+18748743baa)
└── review-soul-approval-90 (55c40294dbf)
      └── soul-approval-card-89 (+ec142199855, b80d5e8bc76, 3b023dbefd6)

50ddd4a950e (23 behind main; also the empty fix-win-codex-config-warning tip)
├── review-navigation-94 (44628a006c5, f76e3ffe988)
│     └── local-orca-task-workspace / kelpie (+abbc76ccef9, bc0432181c7)
├── fix-chat-row-overlap (3)
├── willy-get-status-sweeps (10)
└── sync/upstream-20261213 (116)
```

To land the 114 work, merge only `114-chat-owner-turn`, which already contains every 114 change. If you merge the standalone `114-inline-approvals`, `114-approval-activity` or `114-chat-excerpts` on top, the same patches apply twice under different SHAs.

## Per-branch detail

### `loadxf/108-chat-tab-close`: closing a chat tab only hides it

- Commits:
  - `bae8d121953`: closing a bot's chat tab only hides it, with no prompt to stop the bot.
  - `6bd89f05a86`: closing any chat tab only hides it, and the agent keeps working.
  - `3ed7a04f146`: closing a tab before its create call answers also only hides it.
- Changes: 18 files (+667/-112).
  - `workspace-tab-close-commands.ts` drops the stop-on-close prompt.
  - `tabs-close-actions.ts`, `structured-agent-session-close*.ts` and a new `structured-agent-session-launch-dismissal.ts` handle the before-create case.
  - `structured-agent-session-host-tab-retirement.ts` and a new `older-host-hidden-chats.ts` keep hidden chats hidden for older hosts.
  - The RPC params gain a field in `structured-agent-session-params.ts`, regenerated in `rpc-params-catalog.generated.ts`.
- Behaviour: a closed chat tab is hidden, not stopped.

### `loadxf/111-willy-owner-authority`: Willy owner-level authority

- 12 commits ahead at the snapshot, tip `c4c0bce5797`. Oldest first:
  - `66c46240f4f`: Bind verified Willy requests to scoped bot actions.
  - `9d1919fd1b6`: Verify Willy task grants through delivery and settlement.
  - `4cefd274f1d`: Apply scoped Willy authority to local business actions.
  - `4a1dabf5605`: Mediate bot-attributed actions in Orca settings.
  - `8739865b508`: Preserve avatar contract and tighten grant input typing.
  - `3bd7d075757`: Resolve settings selection from the local bot catalog.
  - `bd9cec74b35`: Require exact local approval for SOUL and delegation changes.
  - `605f01b8881`: Stage first-run SOUL changes for owner review.
  - `3a51ee5c1e8`: Scope verified Orca integration effects and provider checks.
  - `4c99adc7cf5`: Keep integration schemas lazy and reuse artifact lookup.
  - `bcacd1de08f`: Separate verified provider checks from connection setup.
  - `c4c0bce5797`: Authorize exact local provider enrollments.
- `c4c0bce5797` (49 files, +2124/-232) commits work that earlier inventories saw only as uncommitted files:
  - New `verified-plugin-consent.ts`, `verified-enrollment.ts`, `verified-tool-enrollment.ts` and `src/shared/fork-assistant/willy-provider-enrollment.ts`.
  - Changes to `plugins.ts`/`plugin-rpc-slots.ts`, `rpc-call-context.ts` and `willy-delegation-scope.ts`.
  - Changes to the RPC param contracts for connector setup, bot tools, Google, MCP servers and Orca account.
- What the whole branch adds:
  - `docs/willy-owner-authority.md`.
  - Scoped authority in the CLI handlers: auth, artifacts, Google, Jira, Linear, Slack, webhooks, computer, `bot propose` and orchestration send/worker-start.
  - `owner-delegation-scope.ts` with `--owner-scope-file`.
  - `src/main/fork-assistant/willy-*`: owner authority, delegated action, business routes and provider check.
- Behaviour, per the branch doc:
  - A request typed in Willy's own local chat, or a fresh local comment on his item, starts a verified turn. In it, Willy can run a listed set of Orca operations.
  - Willy can delegate one task with a 1-8 operation JSON scope. Each operation runs once, and the grant expires after at most 30 minutes.
  - SOUL changes need exact owner approval in **Waiting for your OK**.
  - Provider sign-ins and enrollments need an exact local authorization.
- The worktree was dirty at the snapshot. That work is in no commit.

### The 114 stack: owner turns, inline approvals, Activity, chat excerpts

The 114 branches are listed bottom to top.

**`114-turn-review` (5).**

- `d9680a9b334`: Give verified owner turns fresh context in outside assistant chats.
- `0cf62fe7e38`: Guide bots to include sanitized chat excerpts.
- `819995e9c1b`: Preserve outside reply proposals across verified owner turns.
- `25a2dd1e91b`: Align reply hints across orchestration mail views.
- `04de5b85bb4`: Isolate Antigravity continuity and ambiguity fixtures.

**`114-approval-review` (13).** It adds 8 commits on top of `114-turn-review`:

- `e1b44f3f6e3` Show assistant approvals in originating chats, and `d325de1edaa` Preserve verified outside reply routes and scoped asks. These are patch-equivalent to `114-inline-approvals` `bf486339ec6`/`4bb507fbb85`.
- `edf166ab4cc` Surface pending approvals in Needs You and Activity. Patch-equivalent to `114-approval-activity` `c7214efb473`.
- `63d21f31425`: Share authenticated assistant approval review across desktop surfaces.
- `f86ce560362`: Use the typed empty item response in the integrated approval fixture.
- `9bff38ad369` Verify exact approval claims and expired reads through reconnect. Test-only: `assistant-owner-chat-rpc.test.ts` and `use-assistant-asks.test.tsx`.
- `dd8f21c0d66`: Recover bounded outside reply context and separate provider transitions (19 files, +1036/-687).
- `84ad81056cd` Supply the chat identity in the reconnect fixture. A one-line fixture fix for `9bff38ad369`.

**`114-chat-owner-turn` (14).** It adds `b9823bcc40e` on top of `114-approval-review`: Make approval processing, review and outcomes clear across desktop surfaces (21 files, +567/-242).

- `AssistantAsksSection.tsx`, `AssistantApprovalService.tsx` and `use-assistant-asks.ts` are reworked.
- New `assistant-ask-copy.ts`.
- Activity inbox rows and dot, `SidebarAgentsList.tsx`, `BotActivityPanel.tsx`, `BotItemsSection.tsx`, the structured dock footer and `fork-en.json` change.
- Its worktree was dirty at the snapshot.

**The "stuck tool-less bot chats" fix.** It exists in `d9680a9b334` and `dd8f21c0d66`, both included in `114-chat-owner-turn` (true at the snapshot time, 2026-12-15 10:18:54 UTC; that branch has kept moving since, so later commits on it may extend the fix).

- The problem: on `main`, every outside chat of the assistant gets only `assistantOutsidePreamble`, with no memory, no turn context and the outside-chat fence. `rpc-call-context.ts` refuses its tool calls through `assertNotFromOutsideChat`. As a result, an owner who spoke in such a chat got a bot that could not act.
- `d9680a9b334` (26 files, +642/-60) adds `assistant-outside-owner-launch.ts` (`outsideOwnerLaunch(record)`) and `assistant-outside-owner-context.ts` (`prepareOutsideAssistantProviderContext`).
  - In `bot-structured-session-wiring.ts`, a verified owner launch skips the outside preamble and the outside fence. It gets the normal `botSessionInstructions`, plus `owner.replyContext` appended when one is present.
  - In `structured-agent-session-launch-permission.ts`, `structuredAgentSessionAttachPermission` becomes `structuredAgentSessionAttachLaunch`. It returns both `launchPermissionMode` and a `prepareProviderContext` hook, which runs under the attach lock's `commit`.
  - In `rpc-call-context.ts`, when a bot caller is in an outside chat, `isOutsideAssistantOwnerToolCall` is awaited. A proved owner tool call drops the caller's own session from the outside-chat candidates, so its tools are no longer refused.
  - Turn handover, delivery loop and input readiness carry the owner turn through. `agent-session-record-command.ts` records it.
- `dd8f21c0d66` bounds the reply context.
  - A new journal read, `journal-domain-outside-reply-source.ts`, with indexes in `journal-submission-window-indexes.ts`, rebuilds a bounded outside reply context in `assistant-outside-owner-reply-context.ts`.
  - It separates provider transitions (launch permission, input readiness, delivery loop and failure words), so a provider switch does not reuse the prior owner context.
  - It rewrites `assistant-antigravity-owner-chat.test.ts`.

**Behaviour of the whole stack:**

- Pending approvals show in the chat that raised them, in Needs You and in Activity, on desktop and phone. They are claimed exactly and survive reconnect.
- A verified owner turn in an outside assistant chat gets fresh context, working tools and preserved reply proposals.
- Bots are told to quote sanitized chat excerpts.

### `loadxf/willy-get-status-sweeps`: Get Status sweeps

- 10 commits at the snapshot, tip `d023dda5cee`:
  - `d36bd94dabc`: CLI status-sweep preview and run workflow.
  - `1f7b005aadf`: review fixes F1-F7 and remote scope.
  - `066e6c1aede`: closes the archive race (N1-N5).
  - `327e57a5b60`: removes a real-time wait from a test.
  - `d4474ac78d1`: makes mail to archived chats fail visibly and bounce.
  - `b012ce330f2`: hardens archive commit, rollback, clear lineage and poll errors.
  - `97852f80c9b`: removes an empty catch.
  - `df3d6a00d01`: avoids the blocking transaction helper outside the db layer.
  - `dd013a3de92`: makes escalations bounce to archived chats once, with one SQLite savepoint around retirement and the bounce insert (F2, F3). It moves surface retirement to a new `structured-agent-session-surface.ts` and revokes caller tokens when a session stopped before a close error (F4).
  - `d023dda5cee`: adds a new `fork-status-sweep-coordinator-guard.ts`, which skips chats with active workers, unread Run reports, pending asks or gates, or open bound Runs. The guard runs at listing, pre-dispatch, `admitArchive` and post-stop commit. This commit also removes `retireChatRuns` from `archiveChatSessionAuthorized`, so archive and unarchive keep Run bindings.
- What it adds:
  - The CLI command `orca bot status-sweep preview|run`.
  - The RPC methods `bots.fork.previewStatusSweep` and `bots.fork.runStatusSweep`.
  - The implementation in `src/main/fork-bots/fork-status-sweep*.ts`.
- Behaviour: the sweep reuses native Finalize Chat review and archive for chats dormant for more than 12h. It needs verified owner-chat authorization. Mail to archived chats bounces.
- Based on `50ddd4a950e`.

### `loadxf/fix-chat-row-overlap`: overlapping activity rows in Orca Chat

- Commits: `e617daaf309`, `20b314ccff1` and `565c2aaf167`.
- What changes: folded bot-request mail and hidden bar-only rows stop joining activity rows, and both are folded from one snapshot.
- Files: 7 (+343/-26), among them `native-chat-activity-rows.ts`, `mobile-bot-request-folded-mail.ts` and the mobile transcript row hooks.
- Based on `50ddd4a950e`.

### `loadxf/review-navigation-94` and `loadxf/local-orca-task-workspace` (worktree `kelpie`)

- `review-navigation-94`:
  - `44628a006c5`: a bot row opens its latest chat instead of a new blank one.
  - `f76e3ffe988`: Needs me opens each waiting item's card in Items.
- `local-orca-task-workspace` adds:
  - `abbc76ccef9`: a bot row skips an older host's blank tab.
  - `bc0432181c7`: the opened card stays in view.
- Files:
  - New `open-bot-row-chat.ts` replaces `start-bot-row-chat.ts`.
  - `use-host-bot-row-chat.ts` (renamed from `use-host-bot-new-chat.ts`).
  - `use-needs-me-items.ts` and `use-focused-item-reveal.ts`.
- This branch reverses the "a bot entry always starts a new chat" behaviour on `main` (`def910903f2`, `a038db99b92`).
- Based on `50ddd4a950e`. The branch name does not describe its content.

### `loadxf/project-room-add-bots` and its review branches

- `b1c9fb3f849`: Let the project room's member picker add bots to its project (9 files). Both `review-project-room-picker-95` and `review-project-room-add-bots-96` point at it.
- `18748743baa`: makes the adds concurrent-safe, with phone and paired-web parity. With this commit the branch totals 29 files (+1167/-238).
- Files:
  - New `fork-project-room-update.ts` and `fork-project-room-listing.ts`.
  - `BotGroupMembersDialog.tsx` is reworked.
  - `ForkProjectRoomMembersNote.tsx` is deleted.
- Behaviour: adding a bot in a project room's member picker also assigns the bot to the project.

### `loadxf/review-soul-approval-90` and `loadxf/soul-approval-card-89`

- `55c40294dbf` tells the owner where an ask waits, in both the receipt and the chat line. It touches `assistant-ask-announce.ts` and `assistant-ask-store.ts`.
- `soul-approval-card-89` adds three test-only commits: `ec142199855`, `b80d5e8bc76` and `3b023dbefd6`.
- The `review-soul-approval-90` worktree is a detached HEAD at `ec142199855`.
- The live SOUL proposal flow is on `111-willy-owner-authority` (`bd9cec74b35`, `605f01b8881`).

### `loadxf/fork-bible-115`

- `dd9b40d0926` "docs: Orca Blue fork bible [item 115]" adds this bible.
- At the snapshot, this rewrite of section 16 and `appendix-c-fork-protection-map.md` were uncommitted in its worktree.

### `sync/upstream-20261213`: partial upstream sync

- **Base:** `50ddd4a950e`, the ledger's fork base B and `git merge-base main sync/upstream-20261213`. It is 23 commits behind `main`. The last upstream already in `main` is `e3dcf67900e`. The empty `fix-win-codex-config-warning` branch plays no part in the sync.
- **Target:** T is `907a322ad9f` (upstream, 2026-12-13). The range from `e3dcf67900e` is 5302 upstream commits in 3436 checkpoints.
- **Applied so far:** at the snapshot tip `e1e64860c9b` (116 ahead, 23 behind), checkpoints CP0001-CP0028 are applied, with CP0020 split into A/B.
  - They are 29 first-parent merges, `26f1797d543` … `a5c1a1f84fe`.
  - They bring upstream `057c781a1bd` through `8466ad5deb2`, which is 50 upstream commits. That is under 1% of the range.
- **Fork commits (U01-U29):**
  - `264749804e5` [U01] creates the ledger.
  - Each checkpoint has a per-checkpoint "record upstream checkpoint" commit: `f674a13c04f`, `e79fdbbfe99`, `f242f3cba49`, `459ab434702`, `c15bdb544ab`, `b4a6a00eb8d`, `28a729d5fac`, `76afee3b958`, `6a2a177a7b6`, `d280e94a857`, `638399a9562`, `0ba42a88201`, `a615ed28e83`, `8f0e37f298d`, `543ba47ba3f`, `3531425d54f`, `93eb193abc7`, `3e91d3e7325`, `fd92eae8e60`, `dac2c0660f0`, `f23c6a92e18`, `0ae7bd06835`, `daf0c798746`, `cfc6b928e54`, `e43ab6fcc07`, `b8f7e20a42f`, `e663ada4448`, `9b0b5dfdb8e` and `e1e64860c9b`.
  - Follow-up docs: `0d0460a656e`, `b7314ebad91` and `eaae4cc00d5`.
  - Code fixes:
    - `5820e642474` [U02] stubs the worker-chat guard reads in the structured-session RPC fixture.
    - `69b7c37c4e5` [U05] joins the tidy-up rig's MEMORY.md paths.
    - `c6ee74146cf` [U13] makes the CP0012 fixtures portable to Windows.
    - `3e06218acfe` [U14] gates the new upstream RPCs `bots.chats.open` and `automation.cancelRun` in `assistant-read-catalog.ts` and `command-classification.ts`.
- **Ledger and protection map:** `docs/upstream-sync/2026-12-13/ledger.md` and `docs/upstream-sync/2026-12-13/fork-protection-map.md` exist **only on this branch**. At the snapshot tip `e1e64860c9b`, neither is on `main`. The protection map is copied verbatim in [Appendix C](appendix-c-fork-protection-map.md).
- The worktree was dirty at the snapshot: the next checkpoint was in progress and uncommitted.
- Merging the branch into `main` means first reconciling the 23 newer `main` commits.

## Willy-tracker titles mapped

| Tracker title                                                                     | Where           | Evidence                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Willy default avatar FAS-03                                                       | in main         | `willy-fas-03-avatar` (`0f42e26b049`) merged via `cb55d001a81`                                                                                                                                                                       |
| 15 fuzzy sea creature avatars                                                     | in main         | `fuzzy-sea-creature-avatars` merged via `cb55d001a81`                                                                                                                                                                                |
| Needs Me question/answer cards                                                    | in main         | `needs-me-cards` merged via `2b8a795787c`                                                                                                                                                                                            |
| Recents avatar size fix + missing Foreman avatar + Willy as 16th mascot           | in main         | `recents-avatars-willy-f16` via `c2348adc283` (F16: `449edb0ab6c`, `c8370feaa2f`), plus `native-avatar-compatibility-61` via `80b58afa958`                                                                                           |
| fork_agent_not_fenceable on new bots / bot memory fencing                         | in main         | `bot-memory-fencing-72` (`fa695b47d40`, `a0a1feb4ce0`), merged with parity in `2581f86fa68`                                                                                                                                          |
| Willy parity with Foreman                                                         | in main         | `willy-owner-chat-parity` (`17c643c361f`, `1b366b313c7`, `886b3fad459`, `69bb0a50cd0`) plus `b9c8f803322`, `223b48c0bf4`                                                                                                             |
| SOUL.md approval card fix and live soul proposal flow                             | not in main     | card fix on `review-soul-approval-90`/`soul-approval-card-89`; proposal flow on `111-willy-owner-authority`                                                                                                                          |
| overlapping activity rows in Orca Chat                                            | not in main     | `fix-chat-row-overlap`                                                                                                                                                                                                               |
| advisory slop-killer CI check (`slop_scan.py --changed`, `slop_ast.py --changed`) | **not found**   | no branch, commit or file mentions `slop_scan`/`slop_ast` (finding from the previous inventory; see Unverified)                                                                                                                      |
| Windows Codex config warning fix                                                  | **not started** | `fix-win-codex-config-warning` is an empty branch created 2026-12-14 22:16 -0600 from `origin/main` `50ddd4a950e`, with 0 commits. No fork fix exists. Upstream's `e3834cc22b4` (#46103, not Windows-specific) is already in `main`. |
| chat tab close                                                                    | not in main     | `108-chat-tab-close`                                                                                                                                                                                                                 |
| Get Status sweeps                                                                 | not in main     | `willy-get-status-sweeps`                                                                                                                                                                                                            |
| project-room add-bots from chat picker                                            | not in main     | `project-room-add-bots` (+ review-95/96)                                                                                                                                                                                             |
| open most recent active chat from the bot list                                    | not in main     | `review-navigation-94` `44628a006c5`, extended by `abbc76ccef9`                                                                                                                                                                      |
| open matching Needs Me card from an issue                                         | not in main     | `review-navigation-94` `f76e3ffe988`, extended by `bc0432181c7`                                                                                                                                                                      |
| Willy owner-level authority                                                       | not in main     | `111-willy-owner-authority` (12 commits, dirty worktree)                                                                                                                                                                             |
| stuck tool-less bot chats                                                         | not in main     | `d9680a9b334` and `dd8f21c0d66` on `114-chat-owner-turn` at the 2026-12-15 10:18:54 UTC snapshot (see the 114 section)                                                                                                               |
| inline approval buttons                                                           | not in main     | `e1b44f3f6e3`, `63d21f31425` and `b9823bcc40e` on `114-chat-owner-turn` (originally `114-inline-approvals`)                                                                                                                          |

## Files changed only by merges

Five paths differ between `e3dcf67900e` and `main`, but no non-merge commit touches them.

- All five were changed in the conflict resolution of `6ff8c322748` ("Merge upstream stablyai/orca main (e3dcf67900e) into the bots-first fork"), which is inside PR #3 (`37e548305cc`).
- `git show --remerge-diff 6ff8c322748` covers 22 files (+42/-578); these 5 paths are the merge-only part of it (+22/-7).
- The later merges `37e548305cc`, `30b8de5c29c` and `40ba32097ae` only carried these changes forward.

| Path                                                                                       | Change                                                                                                               | Recorded reason                                                       |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `src/main/bots/bot-mail-chat.performance.test.ts`                                          | Control 3 expects `botHomeMailSession` to keep the same Home when the bot's agent changes to `codex`.                | "a Home on another provider is kept (B48)", plan 5.7                  |
| `src/main/startup/main-process-ready.ts`                                                   | After `initializeReadyFoundation()`, lazily imports `../fork-store/fork-store` and calls `loadActiveForkStore(...)`. | moved here because the upstream file it lived in hit its 300-line cap |
| `src/renderer/src/components/native-chat/usage/NativeChatUsageLimitCard.tsx`               | Renders `{actions?.continueWithModel}` in the `tools` slot.                                                          | upstream deleted `NativeChatUsageLimitRow`                            |
| `src/renderer/src/components/native-chat/usage/native-chat-usage-limit-actions-context.ts` | Adds optional `continueWithModel?: ReactNode` to `UsageLimitActions`.                                                | same, plan 5.7                                                        |
| `src/shared/bots/bot-sidebar-tree.test.ts`                                                 | Adds an `orphan` workspace and expects the tabless `elsewhere` chat to be listed.                                    | "the sidebar tree lists a tabless chat (B08)"                         |

When merging upstream, a replayer must re-create these edits by hand.

## Unverified

- Hunks were read line by line only for `d9680a9b334` (`bot-structured-session-wiring.ts`, `structured-agent-session-launch-permission.ts`, `rpc-call-context.ts`). Every other branch summary comes from commit messages, `--stat` and branch docs.
- What the uncommitted work in `111-willy-owner-authority`, `114-chat-owner-turn` and `upstream-sync-20261213` is for. Only clean or dirty state was recorded.
- Whether every hunk of `stash@{0}` actually landed in PR #15.
- The slop-killer CI check "not found" result carries over from the earlier inventory. The `-G'slop_scan|slop_ast'` re-check across all refs had not finished when this was written. Whether the check exists outside this repository was not checked.
- Commit totals on the sync branch (5302 commits, 3436 checkpoints, 50 applied) come from its ledger and were not recomputed at the snapshot.
