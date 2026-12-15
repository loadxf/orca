# 16. In flight: work not in `main`

This section lists every local branch, Orca worktree, `origin/loadxf/*` ref and `sync/*` ref of `B:/orca` as of 2026-12-15, measured against local `main` at `223b48c0bf4`. A branch that is not an ancestor of `main` is **not shipped**. A replayer who rebuilds Orca Blue from `main` does not get any of it. Ahead and behind counts come from `git rev-list --count main..<b>` and `<b>..main`. "Merged" means `git merge-base --is-ancestor <b> main` succeeded. Uncommitted changes were read with `git -C <path> status --short`, read-only.

Summary: 15 refs are fully merged. 16 local branches are unmerged, and so is `sync/upstream-20261213`. Three worktrees hold uncommitted work: `111-willy-owner-authority`, `114-chat-owner-turn` and `upstream-sync-20261213`. No `origin/sync/*` ref exists. The only `origin/loadxf/*` refs are the three `mobile-*` branches, and all three are merged.

## Inventory

| Branch | Worktree | Ahead | Behind | State | Uncommitted |
| --- | --- | --- | --- | --- | --- |
| `loadxf/108-chat-tab-close` | `B:/orca/.orca/worktrees/orca/108-chat-tab-close` | 3 | 0 | unmerged | clean |
| `loadxf/111-willy-owner-authority` | `B:/orca/.orca/worktrees/orca/111-willy-owner-authority` | 11 | 0 | unmerged | **34 entries** |
| `loadxf/114-approval-activity` | `B:/orca/.orca/worktrees/orca/114-approval-activity` | 1 | 0 | unmerged, patch-equivalent in 114-chat-owner-turn | clean |
| `loadxf/114-chat-excerpts` | `B:/orca/.orca/worktrees/orca/114-chat-excerpts` | 1 | 0 | unmerged, patch-equivalent in 114-chat-owner-turn | clean |
| `loadxf/114-chat-owner-turn` | `B:/orca/.orca/worktrees/orca/114-chat-owner-turn` | 10 | 0 | unmerged (top of the 114 stack) | **24 entries** |
| `loadxf/114-inline-approvals` | `B:/orca/.orca/worktrees/orca/114-inline-approvals` | 2 | 0 | unmerged, patch-equivalent in 114-chat-owner-turn | clean |
| `loadxf/114-turn-review` | `B:/orca/.orca/worktrees/orca/114-turn-review` | 5 | 0 | unmerged, ancestor of 114-chat-owner-turn | clean |
| `loadxf/fix-chat-row-overlap` | `C:/Users/justi/orca/workspaces/orca/fix-chat-row-overlap` | 3 | 23 | unmerged | clean |
| `loadxf/local-orca-task-workspace` | `C:/Users/justi/orca/workspaces/orca/kelpie` | 4 | 23 | unmerged | clean |
| `loadxf/review-navigation-94` | `C:/Users/justi/orca/workspaces/orca/review-navigation-94` | 2 | 23 | unmerged, ancestor of local-orca-task-workspace | clean |
| `loadxf/project-room-add-bots` | `C:/Users/justi/orca/workspaces/orca/project-room-add-bots` | 2 | 0 | unmerged | clean |
| `loadxf/review-project-room-add-bots-96` | `C:/Users/justi/orca/workspaces/orca/review-project-room-add-bots-96` | 1 | 0 | unmerged, ancestor of project-room-add-bots | clean |
| `loadxf/review-project-room-picker-95` | `C:/Users/justi/orca/workspaces/orca/review-project-room-picker-95` | 1 | 0 | unmerged, same tip as -96 | clean |
| `loadxf/soul-approval-card-89` | `C:/Users/justi/orca/workspaces/orca/soul-approval-card-89` | 4 | 0 | unmerged | clean |
| `loadxf/review-soul-approval-90` | `C:/Users/justi/orca/workspaces/orca/review-soul-approval-90` (worktree is a **detached HEAD** at `ec142199855`, not at the branch tip) | 1 | 0 | unmerged, ancestor of soul-approval-card-89 | clean |
| `loadxf/willy-get-status-sweeps` | `B:/orca/.orca/worktrees/orca/willy-get-status-sweeps` | 8 | 23 | unmerged | clean |
| `sync/upstream-20261213` | `C:/Users/justi/orca/workspaces/orca/upstream-sync-20261213` | 116 | 23 | unmerged | **15 staged entries** |
| `loadxf/bot-fencing-willy-combined-76` | `C:/Users/justi/orca/workspaces/orca/bot-fencing-willy-combined-76` | 0 | 0 | merged (tip = `main`) | clean |
| `loadxf/fork-bible-115` | `B:/orca/.orca/worktrees/orca/fork-bible-115` | 0 | 0 | merged (tip = `main`) | this bible only |
| `loadxf/bot-memory-fencing-72` | `.../bot-memory-fencing-72` | 0 | 7 | merged | clean |
| `loadxf/willy-owner-chat-parity` | `.../willy-owner-chat-parity` | 0 | 6 | merged | clean |
| `loadxf/native-avatar-compatibility-61` | `.../native-avatar-compatibility-61` | 0 | 11 | merged | clean |
| `loadxf/recents-avatars-willy-f16` | `.../recents-avatars-willy-f16` | 0 | 25 | merged | clean |
| `loadxf/fix-win-codex-config-warning` | `B:/orca/.orca/worktrees/orca/fix-win-codex-config-warning` | 0 | 23 | merged | clean |
| `loadxf/integrate-50-51-54` | `.../integrate-50-51-54` | 0 | 35 | merged (same tip `bd0d7b597b5` as pre-sync-test-ratchets) | clean |
| `loadxf/pre-sync-test-ratchets` | `.../pre-sync-test-ratchets` | 0 | 35 | merged | clean |
| `loadxf/needs-me-cards` | `.../needs-me-cards` | 0 | 42 | merged | clean |
| `loadxf/fuzzy-sea-creature-avatars` | `.../fuzzy-sea-creature-avatars` | 0 | 43 | merged | clean |
| `loadxf/willy-fas-03-avatar` | `.../willy-fas-03-avatar` | 0 | 45 | merged | clean |
| `loadxf/mobile-round-dec06b` and `origin/` | none | 0 | 47 | merged (PR #20) | n/a |
| `loadxf/mobile-audit-dec06` and `origin/` | none | 0 | 62 | merged (PR #19) | n/a |
| `loadxf/mobile-fixes-dec05` and `origin/` | none | 0 | 84 | merged (PR #18) | n/a |

The main checkout `B:/orca` shows only `?? .orca/`, which is the worktree folder.

Branches 23 behind `main` fork from `50ddd4a950e`, the tip of `fix-win-codex-config-warning` and the base of the upstream sync. They lack the avatar, fencing and Willy-parity merges that came later (`c2348adc283`, `80b58afa958`, `2581f86fa68`, `223b48c0bf4`). Branches 0 behind start from the current `main`.

## Stacking

```
main (223b48c0bf4)
├── 114-turn-review (5) ── 114-chat-owner-turn (+5 = 10)
│        the +5 are re-applied, patch-equivalent copies (git cherry "-") of:
│        114-inline-approvals (2), 114-approval-activity (1), plus new 63d21f31425, f86ce560362
├── 114-chat-excerpts (1)  patch-equivalent to 0cf62fe7e38 inside 114-turn-review
├── 114-inline-approvals (2)   (standalone off main)
├── 114-approval-activity (1)  (standalone off main)
├── 111-willy-owner-authority (11)
├── 108-chat-tab-close (3)
├── review-project-room-add-bots-96 = review-project-room-picker-95 (b1c9fb3f849)
│        └── project-room-add-bots (+18748743baa)
└── review-soul-approval-90 (55c40294dbf)
         └── soul-approval-card-89 (+ec142199855, b80d5e8bc76, 3b023dbefd6)

50ddd4a950e (23 behind main)
├── review-navigation-94 (44628a006c5, f76e3ffe988)
│        └── local-orca-task-workspace / kelpie (+abbc76ccef9, bc0432181c7)
├── fix-chat-row-overlap (3)
├── willy-get-status-sweeps (8)
└── sync/upstream-20261213 (116)
```

To land the 114 work, merge only `114-chat-owner-turn`. It already contains every 114 change. Merging the smaller branches on top would apply the same patches twice under different SHAs.

## Per-branch detail

### `loadxf/108-chat-tab-close`: chat tab close only hides
- Commits: `bae8d121953` closing a bot's chat tab only hides it, with no prompt to stop the bot. `6bd89f05a86` closing any chat tab only hides it, and the agent keeps working. `3ed7a04f146` closing a chat's tab before its create call answers also only hides it.
- Changes: 18 files (+667/-112). `workspace-tab-close-commands.ts` drops the stop-on-close prompt (-54 lines). `tabs-close-actions.ts`, `structured-agent-session-close*.ts` (main runtime and renderer), and a new `structured-agent-session-launch-dismissal.ts` handle the before-create case. `structured-session-restore.ts` is also changed. The tab-retirement files (`structured-agent-session-host-tab-retirement.ts`) and a new `older-host-hidden-chats.ts` keep hidden chats hidden for older hosts. The RPC params gain a field in `structured-agent-session-params.ts`, and `rpc-params-catalog.generated.ts` and `structured-agent-session-surface-capabilities.ts` change with it.
- Behaviour: once merged, a closed chat tab means hidden rather than stopped. The agent keeps running.

### `loadxf/111-willy-owner-authority`: Willy owner-level authority (stacked on current main)
- Commits (oldest first): `66c46240f4f` Bind verified Willy requests to scoped bot actions; `9d1919fd1b6` Verify Willy task grants through delivery and settlement; `4cefd274f1d` Apply scoped Willy authority to local business actions; `4a1dabf5605` Mediate bot-attributed actions in Orca settings; `8739865b508` Preserve avatar contract and tighten grant input typing; `3bd7d075757` Resolve settings selection from the local bot catalog; `bd9cec74b35` Require exact local approval for SOUL and delegation changes; `605f01b8881` Stage first-run SOUL changes for owner review; `3a51ee5c1e8` Scope verified Orca integration effects and provider checks; `4c99adc7cf5` Keep integration schemas lazy and reuse artifact lookup; `bcacd1de08f` Separate verified provider checks from connection setup (new since the starting inventory).
- Changes: 230 files (+11168/-1467). Adds `docs/willy-owner-authority.md`. Touches CLI handlers for auth, artifacts, Google, Jira, Linear, Slack, webhooks, computer, `bot propose`, `bot-file-spec` and orchestration send/worker-start. Adds `owner-delegation-scope.ts` and `--owner-scope-file`. On the main side it adds `src/main/fork-assistant/willy-*` (owner authority, delegated action, business routes, provider check) and artifact cloud auth context.
- Behaviour, per the branch doc: a request typed in Willy's own local chat, or a fresh local comment on his item, starts a verified turn. In that turn Willy can run a listed set of Orca operations: `bot model set`, `bot propose-skill`, `bot settings project|skill`, `bot propose-soul`, chat finish/unarchive/continue/switchModel, room thread ops, item status/snooze, schedule enable, project-group rename, repo visibility and `computer.bot`. Willy can delegate one task with a 1-8 operation JSON scope. Each scope entry runs once, and the grant expires after at most 30 minutes. SOUL changes need exact owner approval in **Waiting for your OK**. A verified request may send up to 48 handovers, against 12 for an ordinary turn.
- **Uncommitted work exists only in the worktree**: 31 modified files (+566/-102) across tool OAuth sign-in, Google connect, Orca account and server sign-in, plugin enablement and CLI approval, `invoke-unary.ts`, and `willy-*`. There are also 4 untracked files: `verified-plugin-consent.ts`, `verified-enrollment.ts`, `verified-tool-enrollment.ts` and `src/shared/fork-assistant/willy-provider-enrollment.ts`. This work is not in any commit.

### The 114 stack: owner turns, inline approvals, Activity, chat excerpts
- `114-turn-review` (5): `d9680a9b334` Give verified owner turns fresh context in outside assistant chats; `0cf62fe7e38` Guide bots to include sanitized chat excerpts; `819995e9c1b` Preserve outside reply proposals across verified owner turns; `25a2dd1e91b` Align reply hints across orchestration mail views; `04de5b85bb4` Isolate Antigravity continuity and ambiguity fixtures. 44 files (+1183/-89).
- `114-chat-excerpts` (1): `3af64e623f9`, the same patch as `0cf62fe7e38`. 12 files (+212/-10): bot preamble, skill guides and the `chat-excerpt` CLI.
- `114-inline-approvals` (2): `bf486339ec6` Show assistant approvals in originating chats; `4bb507fbb85` Preserve verified outside reply routes and scoped asks. 37 files (+1754/-266).
- `114-approval-activity` (1): `c7214efb473` Surface pending approvals in Needs You and Activity. 41 files (+1850/-247).
- `114-chat-owner-turn` (10): `114-turn-review` plus `e1b44f3f6e3`/`d325de1edaa` (= inline-approvals), `edf166ab4cc` (= approval-activity), `63d21f31425` Share authenticated assistant approval review across desktop surfaces, and `f86ce560362` Use the typed empty item response in the integrated approval fixture (new since the starting inventory). 124 files (+4934/-617).
  - Changes on the phone: `MobileApprovalReview.tsx`, `MobilePairedApprovalRow.tsx`, `use-home-chat-approvals.ts`, the Needs You group and the Needs Me page.
  - Changes in the CLI and skill guides: `orca-cli.md`, `orchestration.md`, the bundled skill guides, terminal and message views.
  - Changes in main: `assistant-ask-store.ts`/`-hold`/`-announce`/`-run`, external-conversation reply fill and turn-end handling, and `bot-structured-session-wiring.ts`.
  - Behaviour: pending approvals appear in the chat that raised them, in Needs You and in Activity, on desktop and phone. A verified owner turn in an outside assistant chat gets fresh context and keeps pending reply proposals. Bots are told to quote sanitized chat excerpts.
- **Uncommitted in `114-chat-owner-turn`**: 24 entries (18 tracked files, +473/-702), 2 of them staged.
  - Tracked files: ACP and Claude structured launch resolution, journal SQL reads and indexes, structured session delivery loop and input readiness, and `assistant-outside-owner-*`.
  - Untracked: `assistant-antigravity-home-chat.test.ts`, `assistant-antigravity-owner-chat.test-fixture.ts` and `journal-domain-outside-reply-source.ts`.
  - This work exists only uncommitted.

### `loadxf/fix-chat-row-overlap`: overlapping activity rows in Orca Chat
- Commits: `e617daaf309` keep folded bot-request mail out of chat row joins (mobile); `20b314ccff1` keep a hidden row's edges out of activity joins when it draws only a bar; `565c2aaf167` fold bot-request mail and its row joins from one snapshot.
- Changes: 7 files (+343/-26). `native-chat-activity-rows.ts` (shared), the mobile `mobile-bot-request-folded-mail.ts`, `use-mobile-native-chat-transcript-rows.ts`, `use-mobile-native-chat-turn-disclosure.ts`, `MobileNativeChatMessage.tsx` and row props. Based on `50ddd4a950e`, 23 behind.

### `loadxf/review-navigation-94` and `loadxf/local-orca-task-workspace` (worktree `kelpie`)
- `review-navigation-94` (2): `44628a006c5` a bot row opens its latest chat, not a new blank one; `f76e3ffe988` Needs me lists each waiting item and opens its card in Items. 28 files (+518/-107).
- `local-orca-task-workspace` adds `abbc76ccef9` (bot rows skip an older host's blank tab and honor the newest pick) and `bc0432181c7` (Needs me stays current and keeps the opened card in view). 38 files (+897/-126).
- Files: a new `open-bot-row-chat.ts` replaces `start-bot-row-chat.ts` (renderer). Also new: `bot-row-chat.ts` (mobile), `use-host-bot-row-chat.ts` (renamed from `use-host-bot-new-chat.ts`), `use-needs-me-items.ts` and `use-focused-item-reveal.ts`. Changed: `bot-chat-tree.ts`/`-schema.ts`, `bot-chat-tree-overlay.ts`, `phone-owner-gate.ts`, and `mobile-session-item-target.ts`.
- Behaviour: a bot row opens the bot's latest chat instead of a blank new chat. This reverses the "a bot entry always starts a new chat" behaviour on `main` (`def910903f2`, `a038db99b92`). Needs me opens the matching card in Items. The branch name does not describe its content. Both branches are based on `50ddd4a950e`.

### `loadxf/project-room-add-bots` and its review branches
- `review-project-room-picker-95` and `review-project-room-add-bots-96` both point at `b1c9fb3f849`, Let the project room's member picker add bots to its project (9 files, +334/-87). `project-room-add-bots` adds `18748743baa`, concurrent-safe adds with phone and paired-web parity (29 files total, +1167/-238).
- Files:
  - New in main: `fork-project-room-update.ts` and `fork-project-room-listing.ts`.
  - Changed in main: `fork-project-bots.ts`, `-room-guard.ts`, `-room-sync.ts` and `bot-groups.ts` RPC.
  - Renderer: `BotGroupMembersDialog.tsx` is reworked. New `BotGroupProjectRoomNotes.tsx` and `bot-group-members-dialog-copy.ts`. `ForkProjectRoomMembersNote.tsx` is deleted.
  - Mobile: `MobileBotGroupMembers.tsx` and `bot-group-refusal.ts`.
  - Shared: `bot-group-pick.ts`, and `bot-group-record-schema.ts` is changed.
- Behaviour: adding a bot in a project room's member picker also assigns it to the project.

### `loadxf/review-soul-approval-90` and `loadxf/soul-approval-card-89`
- `55c40294dbf` fix(assistant): tell the owner where an ask waits, in the receipt and the chat line. It changes `assistant-ask-announce.ts`, `assistant-ask-store.ts` and tests. `soul-approval-card-89` then adds three test-only commits: `ec142199855`, `b80d5e8bc76` and `3b023dbefd6`. They drop the mocked Home test and the copy assertions. 3 files (+147/-3) in the final diff. Note that review-90 shows 4 files (+226), because the tests the later commits removed are still in it.
- The `review-soul-approval-90` worktree is a detached HEAD at `ec142199855`, one commit past that branch's own tip.
- The live SOUL proposal flow (`bot propose-soul`, owner review) is on `111-willy-owner-authority` (`bd9cec74b35`, `605f01b8881`), not on `main`.

### `loadxf/willy-get-status-sweeps`: Get Status sweeps
- Commits: `d36bd94dabc` feat: CLI status-sweep preview and run workflow; `1f7b005aadf` review fixes F1-F7 and remote scope; `066e6c1aede` close the status-sweep archive race and harden sweep execution (N1-N5); `327e57a5b60` test: remove the real-time wait from the archive-race regression; `d4474ac78d1` fail visibly and bounce mail that targets archived chats; `b012ce330f2` harden archive commit, rollback, clear lineage and poll errors; `97852f80c9b` avoid an empty catch in structured mailbox delivery; `df3d6a00d01` avoid the blocking transaction helper outside the db layer in archived mail bounce.
- Changes: 63 files (+8240/-242).
  - CLI: `orca bot status-sweep preview|run` in `bot-status-sweep.ts` and `bot-status-sweep-polling.ts`.
  - RPC: `bots.fork.previewStatusSweep` and `bots.fork.runStatusSweep`, backed by new `src/main/fork-bots/fork-status-sweep*.ts`. Those files cover inventory, eligibility, chat runner, archive step, remote hosts, runs (`StatusSweepRunRegistry`) and post-review activity.
  - Also changes `fork-chat-archive.ts`, `fork-finish-chat.ts`, `bot-chat-replacement.ts`, `bot-chat-session.ts` and the structured-session queued gate and send preparation.
- Behaviour (from `d36bd94dabc`/`066e6c1aede`): the sweep reuses native Finalize Chat review and archive for chats dormant more than 12h. It needs verified owner-chat authorization. It guards concurrency before dispatch and before archive, and reads the archive back to confirm it. Fresh sends and commands to archived chats are refused, and mail to them bounces. Based on `50ddd4a950e`.

### `sync/upstream-20261213`: partial upstream sync
- Base: `50ddd4a950e`, which the ledger calls fork base B. That is 23 commits behind current `main`, so it lacks the avatar, fencing and Willy-parity merges listed above.
- Target T is `907a322ad9f` (upstream, 2026-12-13). The range from `e3dcf67900e` is 5302 upstream commits in 3437 checkpoints.
- Applied so far: CP0001-CP0028 (CP0020 split into A/B), as 28 first-parent merges `26f1797d543` … `a5c1a1f84fe`. They bring upstream `057c781a1bd` through `8466ad5deb2`, 50 upstream commits (PRs #54071 … #54156). That is under 1% of the planned range.
- Fork commits on the branch (37 by loadxf, ids U01-U29):
  - `264749804e5` [U01] inventories the frozen sync: `docs/upstream-sync/2026-12-13/ledger.md` and `fork-protection-map.md`.
  - Per checkpoint, a "docs: record upstream checkpoint CPnnnn [Unn]" ledger commit: `f674a13c04f`, `e79fdbbfe99`, `f242f3cba49`, `459ab434702`, `c15bdb544ab`, `b4a6a00eb8d`, `28a729d5fac`, `76afee3b958`, `6a2a177a7b6`, `d280e94a857`, `638399a9562`, `0ba42a88201`, `a615ed28e83`, `8f0e37f298d`, `543ba47ba3f`, `3531425d54f`, `93eb193abc7`, `3e91d3e7325`, `fd92eae8e60`, `dac2c0660f0`, `f23c6a92e18`, `0ae7bd06835`, `daf0c798746`, `cfc6b928e54`, `e43ab6fcc07`, `b8f7e20a42f`, `e663ada4448`, `9b0b5dfdb8e` and `e1e64860c9b`. Follow-up and normalization docs: `0d0460a656e`, `b7314ebad91` and `eaae4cc00d5`.
  - Code and test fixes needed to take upstream: `5820e642474` [U02] stubs the worker-chat guard reads in the structured-session RPC fixture. `69b7c37c4e5` [U05] joins the tidy-up rig's MEMORY.md paths the way the runner does. `c6ee74146cf` [U13] makes the CP0012 removal fixtures portable to Windows. `3e06218acfe` [U14] classifies and gates the new upstream RPCs `bots.chats.open` (behind the caller-token gate and the bot sharing check) and `automation.cancelRun` (free) in `assistant-read-catalog.ts` and `command-classification.ts`.
- Diff versus main (`main...sync`): 424 files (+114328/-2966), mostly the upstream content plus the ledger.
- **Uncommitted, staged in the worktree**: 15 files, the next checkpoint in progress. They cover terminal tail buffer, line controls, redraw row and state, with 3 new tests; `surrogate-safe-text-slice.ts`; and `WorkspaceCleanupStatusChip`/run card. Nothing is committed for them.
- Merging the branch into `main` needs the 23 newer `main` commits reconciled.

## Willy-tracker titles mapped

| Tracker title | Where | Evidence |
| --- | --- | --- |
| Willy default avatar FAS-03 | in main | `willy-fas-03-avatar` (`0f42e26b049`) merged via `cb55d001a81` |
| 15 fuzzy sea creature avatars | in main | `fuzzy-sea-creature-avatars` merged via `cb55d001a81` |
| Needs Me question/answer cards | in main | `needs-me-cards` merged via `2b8a795787c` |
| Recents avatar size fix + missing Foreman avatar + Willy as 16th mascot | in main | `recents-avatars-willy-f16` via `c2348adc283` (F16: `449edb0ab6c`, `c8370feaa2f`), plus `native-avatar-compatibility-61` via `80b58afa958` |
| fork_agent_not_fenceable on new bots / bot memory fencing | in main | `bot-memory-fencing-72` (`fa695b47d40`, `a0a1feb4ce0`), merged with parity in `2581f86fa68` |
| Willy parity with Foreman | in main | `willy-owner-chat-parity` (`17c643c361f`, `1b366b313c7`, `886b3fad459`, `69bb0a50cd0`) plus `b9c8f803322`, `223b48c0bf4` |
| SOUL.md approval card fix and live soul proposal flow | not in main | card fix on `review-soul-approval-90`/`soul-approval-card-89`; live proposal flow on `111-willy-owner-authority` |
| overlapping activity rows in Orca Chat | not in main | `fix-chat-row-overlap` |
| advisory slop-killer CI check (`slop_scan.py --changed`, `slop_ast.py --changed`) | **not found** | no branch, commit or file in any ref mentions `slop_scan`/`slop_ast`. The only "slop" hits are unrelated upstream commits. |
| Windows Codex config warning fix | merged branch; fix commit not identified | `fix-win-codex-config-warning` is merged (it is the sync base). None of the commits after `pre-sync-test-ratchets` names a Codex config warning (they are mobile audio, remote-runtime, git symlink, hook URL, test gate and Gitleaks fixes). No specific commit could be matched. |
| chat tab close | not in main | `108-chat-tab-close` |
| Get Status sweeps | not in main | `willy-get-status-sweeps` |
| project-room add-bots from chat picker | not in main | `project-room-add-bots` (+ review-95/96) |
| open most recent active chat from the bot list | not in main | `review-navigation-94` `44628a006c5`, extended in `local-orca-task-workspace` `abbc76ccef9` |
| open matching Needs Me card from an issue | not in main | `review-navigation-94` `f76e3ffe988`, extended in `local-orca-task-workspace` `bc0432181c7` |
| Willy owner-level authority | not in main | `111-willy-owner-authority`, with uncommitted work |
| stuck tool-less bot chats and inline approval buttons | partly located, not in main | inline approval buttons: `114-inline-approvals` / `114-chat-owner-turn` (`e1b44f3f6e3`, `63d21f31425`). No commit names "stuck" or "tool-less" chats. The owner-turn fresh-context work on `114-turn-review` (`d9680a9b334`) is the closest match, but that link is not confirmed. |

## Files changed only by merges

Five paths differ between `e3dcf67900e` and `main`, but no non-merge commit touches them. All five were changed in the conflict resolution of `6ff8c322748`, "Merge upstream stablyai/orca main (e3dcf67900e) into the bots-first fork". That merge is inside PR #3 (`37e548305cc`, `loadxf/bots-first-build`). `git show --remerge-diff 6ff8c322748` shows exactly these 5 files (+22/-7). The later first-parent merges that `git log` lists for these paths (`37e548305cc`, `30b8de5c29c`, `40ba32097ae`) have empty remerge diffs for them, so they only carried the change. The merge message records the reasons.

| Path | Change | Recorded reason |
| --- | --- | --- |
| `src/main/bots/bot-mail-chat.performance.test.ts` | Control 3 now expects `botHomeMailSession` to return the same Home when the bot's agent changes to `codex` (it previously expected a throw). | "a Home on another provider is kept (B48)", plan 5.7 |
| `src/main/startup/main-process-ready.ts` | After `initializeReadyFoundation()`, lazily imports `../fork-store/fork-store` and calls `loadActiveForkStore(state.activeOrcaProfile?.profile.id)` when a profile id exists. | "the fork store now loads in main-process-ready.ts right after the ready foundation", moved here because the upstream file it used to live in hit its 300-line cap |
| `src/renderer/src/components/native-chat/usage/NativeChatUsageLimitCard.tsx` | Renders `{actions?.continueWithModel}` in the `tools` slot after the account action. | "the usage-limit 'Continue with another model' button moves to the new dock card (upstream deleted NativeChatUsageLimitRow)" |
| `src/renderer/src/components/native-chat/usage/native-chat-usage-limit-actions-context.ts` | Adds optional `continueWithModel?: ReactNode` to `UsageLimitActions`. | same as above, plan 5.7 |
| `src/shared/bots/bot-sidebar-tree.test.ts` | The fixture adds an `orphan` workspace. The test now expects both `greeting` and the tabless `elsewhere` chat to be listed, and the stray case uses `orphan`. | "the sidebar tree lists a tabless chat (B08)" |

A replayer must re-create these edits by hand when merging upstream. No ordinary commit carries them.

## Unverified

- The intent of each unmerged branch comes from commit subjects, bodies, `--stat` output and the branch doc `docs/willy-owner-authority.md`. Hunks were not read line by line.
- What the uncommitted work in `111-willy-owner-authority` and `114-chat-owner-turn` is for. Only file names and sizes were read.
- Which commit fixed the Windows Codex config warning, and whether the slop-killer CI check exists anywhere outside this repository.
- Whether "stuck tool-less bot chats" maps to any 114 commit.
