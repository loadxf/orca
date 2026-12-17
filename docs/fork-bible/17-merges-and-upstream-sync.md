# 17. Merges and upstream sync

This file is for checking that the merges hide no changes. It lists every merge commit on `main` that is not on `upstream/main` (35 in all). For each merge whose result differs from what git would merge automatically, it gives the conflict resolution file by file. It also covers the history between the fork and stock Orca (`stablyai/orca`), the unshipped sync branch `sync/upstream-20261213`, and commits that appear twice under different SHAs.

Method (all read-only, at `main` = `223b48c0bf4`):

- `git log --merges main ^upstream/main` lists the merges.
- `git show --remerge-diff <merge>` re-runs the automatic merge and diffs the result against the committed merge. An empty output means the committed tree equals git's automatic merge, so the merge is clean.
- `git diff-tree --cc <merge>` is used only as a cross-check. It lists files that differ from both parents, and that includes clean automatic merges of files both sides touched.
- PR titles come from `gh pr list -R loadxf/orca --state all`.

## Verdict

| Merge                                                           | Remerge-diff | Verdict                                                                 |
| --------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------- |
| `6ff8c322748` (upstream `e3dcf67900e` into the bots-first fork) | 22 files     | **Conflict resolution with hand-edited content.** See the next section. |
| The other 34 merges                                             | empty        | Clean merge                                                             |

`git diff-tree --cc` lists files for three of the clean merges:

- `2581f86fa68`: `bots-create-offer.ts`
- `2b8a795787c`: `verify-mobile-web-app-bundle.mjs`, `MobileBotItemPage.tsx` and `en.json`
- `7c273788145`: `package.json`

In all three, both parents changed those files and git merged them automatically. The remerge-diff is empty, so no hand edits were made.

This holds for the 2026-12-02 baseline merges too:

- `05970b5f1f1` and `d294a897f7f`, both titled "Merge the updated upstream baseline into the feature branch"
- `66c9473ef4c`
- `0bce8e05ffc`, `3fd1ad428f1`, `0455d97b13b` and `9900fa2ba01`, the "Carry ..." merges

All of these are clean merges.

## The evil merge: `6ff8c322748`

- Date: 2026-12-01
- Parents: `dda17b8c097` (fork tip, `[B50]`) and `e3dcf67900e` (upstream)
- What it brought in: 512 upstream commits, `f0d1fa861ee..e3dcf67900e`, including upstream's Rust file-watcher work.

Its commit message states the intent:

- The "Continue with another model" button moves to the new dock card.
- The agent-settings wrap follows the new structured-host call shape.
- Upstream's `agent.send` and `agent.wait` sit beside the gated `agent.read` (ungated at merge time; `agent.send` was gated later, see the table).
- Three upstream tests are adjusted: B19, B08 and B48.
- Two upstream files reached their 300-line cap, so the fork's lines in them moved.

The remerge-diff confirms all of this. Resolutions by file ("ours" = fork `dda17b8c097`, "theirs" = upstream `e3dcf67900e`):

| File                                                                                              | Conflict         | What the resolution chose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mobile/src/agents/MobileAgentListRows.tsx`                                                       | content          | Combined both. Keeps upstream's `row.stale && props.staleStateEmpty ? null : ...` guard but uses the fork's `GLYPH_STATUS[readDoneIsQuiet(row)]` in place of `GLYPH_STATUS[row.dotState]`.                                                                                                                                                                                                                                                                                                                                                                                                 |
| `src/main/bots/bot-preamble.ts`                                                                   | content          | Kept both imports: the fork's `forkBotTools` and upstream's `botBackgroundCompletionStartsTurn`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `src/main/native-chat/agent-session-journal/journal-storage-bot-schema.ts`                        | content          | Kept both fields in `storedBotStatusNotes`: the fork's `forkProjectJoin` and upstream's `botCreateOfferWithAgent`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/main/runtime/rpc/methods/agent-conversations/agent-conversation-methods.ts`                  | content          | Kept the fork's gated `agent.read` handler (`resolveAgentConversation`, then `assertForkReadsChat`, then `readAgentConversation`). Added upstream's new `agent.send` and `agent.wait` methods with their imports. **At merge time neither had a fork gate.** Later state on `main`: `agent.send` is gated by `assertForkMaySendToChat` since `75eb8be4ec5` (area 03 section 10; `agent-conversation-methods.ts:71-73`); `agent.wait` stays ungated at the method level (it calls `waitForAgentSend`) and is intentionally listed in `NO_BOT_DATA_READS` (`assistant-read-catalog.ts:134`). |
| `src/main/runtime/rpc/methods/agent-launch/agent-launch.ts`                                       | content          | Took upstream's side, which drops the fork's local `HostLaunchContext` type. Hand edit: the import becomes `{ agentLaunchSurfaceFactory, assertForkAgentLaunchFenceable } from './agent-launch-surfaces'` because of the line cap. The guard was renamed later: on `main` the import is `assertForkAgentLaunchAllowed` (`agent-launch.ts:37`).                                                                                                                                                                                                                                             |
| `src/main/runtime/rpc/methods/agent-launch/agent-launch-surfaces.ts`                              | none (hand edit) | Added a re-export of `assertForkAgentLaunchFenceable` from `fork-bots/fork-fenceable-agents`, with a comment about the cap.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/main/runtime/rpc/methods/history/ai-vault.ts`                                                | content          | Hand-written: `assertForkAppRead(context, 'Search across chat history')` placed in upstream's new handler shape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `src/main/runtime/rpc/methods/orchestration/messaging/bot-request-send.ts`                        | content          | Hand-written union of both call shapes: `admitInNewChat(runtime, target, record, args.from, params.subject, chain.projectId, {...})`. Upstream added `args.from`; the fork added `chain.projectId`.                                                                                                                                                                                                                                                                                                                                                                                        |
| `src/main/runtime/rpc/methods/orchestration/messaging/bot-status-note.test.ts`                    | content          | Took upstream's test name "refuses a status to a bot waiting on an ask from a non-home chat" and its `mail.bots[0]!.chatSessionId = RANGER_CHAT` setup. Kept the fork's send `chat: DOCS_CHAT`, which addresses the ask to the receiving chat (B19).                                                                                                                                                                                                                                                                                                                                       |
| `src/main/runtime/workspaces/process-listing/workspace-process-listing.ts`                        | content          | Took upstream's new `ensureRuntimeStructuredAgentSessionHost({...}, request)` call shape and dropped the fork's old single-argument block. Hand edit: `botStructuredSessionHostDeps` is wrapped in `withForkAgentSettings(..., { bots, repos, orcaStore, db })`.                                                                                                                                                                                                                                                                                                                           |
| `src/main/startup/main-process-ready-foundation.ts`                                               | none (hand edit) | Removed the fork's `loadActiveForkStore(profile.profile.id)` line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/main/startup/main-process-ready.ts`                                                          | none (hand edit) | Added `loadActiveForkStore(state.activeOrcaProfile?.profile.id)` right after the ready foundation, by dynamic import of `../fork-store/fork-store`. This is the same behaviour, moved because of the line cap.                                                                                                                                                                                                                                                                                                                                                                             |
| `src/main/fork-bots/fork-continue-with-model.ts`                                                  | none (hand edit) | Import path fix: `botMessageBody` now comes from `../bots/bot-run-message-body`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `src/main/bots/bot-mail-chat.performance.test.ts`                                                 | none (hand edit) | Upstream test "Control 3" changed so a provider mismatch keeps the Home (`toBe(HOME)`), per plan 5.7 / B48.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/renderer/src/components/fork-bots/ForkProjectChatsVirtualRow.tsx`                            | none (hand edit) | `formatShortTimeAgo` import moved from `@/lib/time-format/short-time-ago` to `../../../../shared/time-format/short-time-ago`, following upstream's move.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/renderer/src/components/native-chat/usage/NativeChatUsageLimitRow.tsx`                       | modify/delete    | **Deleted**, which follows upstream. The fork's edits to the row are dropped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/renderer/src/components/native-chat/usage/NativeChatUsageLimitActions.tsx`                   | content          | Took upstream's structure: the `UsageLimitActions` type and context moved to `native-chat-usage-limit-actions-context.ts`. Hand edit: the `continueWithModel` element now renders only when `hasUsageLimitStop && pane.isVisible && epoch && directory && pane.target.kind === 'local'`, and the memo dependencies match.                                                                                                                                                                                                                                                                  |
| `src/renderer/src/components/native-chat/usage/native-chat-usage-limit-actions-context.ts`        | none (hand edit) | Added the optional field `continueWithModel?: ReactNode` to the actions type.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/renderer/src/components/native-chat/usage/NativeChatUsageLimitCard.tsx`                      | none (hand edit) | Renders `{actions?.continueWithModel}` in the new dock card.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeContextMenuPopup.tsx` | content          | Kept upstream's delete-shortcut imports. **Dropped upstream's `WorktreeHandToBotMenuItem` import**, so stock Orca's "hand to bot" item is not in the worktree context menu.                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/shared/bots/bot-sidebar-older-chats-claims.test.ts`                                          | content          | **Dropped three upstream tests**: "takes host evidence from a chat the sidebar does not list", "lets the chat fold when the hidden chat ran on the same host" and "takes no evidence from a worker past the shown finished page". Their `withHiddenB` helper was dropped too. They assume tabless chats are not listed, which B08 changes.                                                                                                                                                                                                                                                 |
| `src/shared/bots/bot-sidebar-tree.test.ts`                                                        | none (hand edit) | Upstream fixture rewritten: a tabless chat (`elsewhere`) is now listed (B08). Added an `orphan` workspace and the assertion `stray` = `['orphan']`.                                                                                                                                                                                                                                                                                                                                                                                                                                        |

For a replayer: re-merging upstream over the fork must reproduce these 22 resolutions. The two gotchas the message records are the 300-line cap on `agent-launch.ts` and `main-process-ready-foundation.ts`, and upstream's deletion of `NativeChatUsageLimitRow.tsx`.

## All merges on `main` not in upstream

The "In" column is the number of commits the second parent brought in (`rev-list --count p1..p2`). All rows except `6ff8c322748` are clean merges.

| Merge         | Date       | Parents                                | Subject / PR                                                                                                                           | In  |
| ------------- | ---------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --- |
| `2581f86fa68` | 2026-12-13 | `5c9345c399a` `69bb0a50cd0`            | Merge Willy owner chat parity with bot memory fencing                                                                                  | 4   |
| `80b58afa958` | 2026-12-13 | `c2348adc283` `af224dde013`            | Merge loadxf/native-avatar-compatibility-61 (item 61): mascots to old phone apps as tile uploads                                       | 1   |
| `c2348adc283` | 2026-12-13 | `50ddd4a950e` `29a686ea7dd`            | Merge loadxf/recents-avatars-willy-f16 (item 61): Recents/avatar fixes, F16 Willy mascot                                               | 10  |
| `2b8a795787c` | 2026-12-13 | `cb55d001a81` `9d48fef984f`            | Merge loadxf/needs-me-cards: clickable Needs you cards                                                                                 | 4   |
| `cb55d001a81` | 2026-12-13 | `408e92013ad` `31097d1ea13`            | Merge loadxf/fuzzy-sea-creature-avatars: Willy FAS-03 avatar, sea creature mascots                                                     | 3   |
| `82debdf5f45` | 2026-12-06 | `1de96968592` `8956ba1f300`            | PR #20 Mobile round 3: menu button everywhere, chat continuity, density, long-press, Willy workers                                     | 14  |
| `1de96968592` | 2026-12-06 | `c41b747f882` `64fc8962adc`            | PR #19 Mobile audit fixes and follow-ups (Dec 6)                                                                                       | 21  |
| `c41b747f882` | 2026-12-05 | `c276ac1312c` `0a46cc106ae`            | PR #18 Phone, iPhone Duo and tablet fixes (Dec 5 round)                                                                                | 9   |
| `c276ac1312c` | 2026-12-05 | `26d7b496230` `7b9c47ab12c`            | PR #17 Claude-style phone menu, chat status icons, Finalize Chat, read-only workers                                                    | 33  |
| `26d7b496230` | 2026-12-04 | `92c4ac398aa` `20e40545ec0`            | PR #16 Name the App Store Connect app for TestFlight submits                                                                           | 1   |
| `92c4ac398aa` | 2026-12-03 | `bff026dadf7` `6c67a100a41`            | PR #15 Fix chat actions, thread lists and status across phone and desktop (contains the Antigravity cherry-picks below)                | 34  |
| `7441d113778` | 2026-12-03 | `a782da97fc0` `5d7816d203e`            | PR #12 Clear tar 7 advisories in native build tooling                                                                                  | 2   |
| `a782da97fc0` | 2026-12-03 | `86d2af777a7` `5ff10ac52c0`            | PR #14 Use Orca Pixel branding across desktop, mobile, and docs                                                                        | 5   |
| `5ff10ac52c0` | 2026-12-03 | `8d2363b8725` `86d2af777a7`            | Merge branch 'main' into loadxf/orca-pixel-branding (main into the PR #14 branch)                                                      | 69  |
| `86d2af777a7` | 2026-12-03 | `7c273788145` `9f643731dfa`            | PR #13 Fix the Bots and Assistant defects from the full scan and its review                                                            | 68  |
| `7c273788145` | 2026-12-02 | `3e632465f06` `9c7e79ed1dd`            | PR #10 Patch supported ws, cross-spawn, and tar advisories                                                                             | 2   |
| `3e632465f06` | 2026-12-02 | `40fbd44fdd1` `c8b8b48bf7c`            | PR #11 Preserve worker Retry focus across StrictMode replay                                                                            | 1   |
| `40fbd44fdd1` | 2026-12-02 | `af3c976fa9c` `acfb76e83fc`            | PR #9 Repair the mobile RPC golden checksums                                                                                           | 1   |
| `af3c976fa9c` | 2026-12-02 | `37e548305cc` `e93f8f4dad1`            | PR #4 Add the Assistant, approvals, and review workflows                                                                               | 73  |
| `37e548305cc` | 2026-12-02 | `f8174facfff` `05970b5f1f1`            | PR #3 Integrate Bots workspaces and controls                                                                                           | 105 |
| `f8174facfff` | 2026-12-02 | `30b8de5c29c` `d294a897f7f`            | PR #2 Fix the top inset on an open portrait iPhone Duo                                                                                 | 2   |
| `30b8de5c29c` | 2026-12-02 | `07707c4fb4b` `a04bcf68dc2`            | PR #1 Finish the upstream Orca sync at daemon protocol 67 (sync/upstream-2026-12-01), which brings `main` up to upstream `e3dcf67900e` | 206 |
| `07707c4fb4b` | 2026-12-02 | `40ba32097ae` `3fd1ad428f1`            | PR #8 Sync the daemon protocol 67 upgrade separately, up to upstream `0781542d9bf`                                                     | 2   |
| `40ba32097ae` | 2026-12-02 | `aa8ef414363` `219ff15845c`            | PR #7 Sync runtime launcher changes while holding daemon protocol 66, up to upstream `6c2a5414e66`                                     | 195 |
| `aa8ef414363` | 2026-12-02 | `f50dabe0773` `9900fa2ba01`            | PR #6 Sync the daemon protocol 66 upgrade separately, up to upstream `c447ac7f632`                                                     | 2   |
| `f50dabe0773` | 2026-12-02 | `f0d1fa861ee` `cf4ad569a9c`            | PR #5 Sync upstream changes before daemon protocol 66, up to upstream `15e75d0feba`                                                    | 117 |
| `66c9473ef4c` | 2026-12-02 | `c7a0f66399e` `05970b5f1f1`            | Merge the validated baseline revisions through Bots (Assistant branch)                                                                 | 10  |
| `05970b5f1f1` | 2026-12-02 | `916f3ebca83` `0bce8e05ffc`            | Merge the updated upstream baseline into the feature branch (Bots branch)                                                              | 9   |
| `d294a897f7f` | 2026-12-02 | `8b3297e61ed` `0bce8e05ffc`            | Merge the updated upstream baseline into the feature branch (iPhone Duo branch)                                                        | 9   |
| `0bce8e05ffc` | 2026-12-02 | `550dbf3e030` `3fd1ad428f1`            | Carry the verified upstream sync stages into the final baseline                                                                        | 5   |
| `3fd1ad428f1` | 2026-12-02 | `0781542d9bf` (upstream) `219ff15845c` | Carry forward upstream launcher changes and baseline fixes before protocol 67                                                          | 4   |
| `0455d97b13b` | 2026-12-02 | `6c2a5414e66` (upstream) `9900fa2ba01` | Carry forward protocol 66 and the cloud audit fix                                                                                      | 2   |
| `9900fa2ba01` | 2026-12-02 | `c447ac7f632` (upstream) `cf4ad569a9c` | Carry forward the cloud dependency fix before daemon protocol 66                                                                       | 1   |
| `c7a0f66399e` | 2026-12-02 | `cff14888460` `916f3ebca83`            | Merge Bots mobile test fix into Assistant                                                                                              | 1   |
| `6ff8c322748` | 2026-12-01 | `dda17b8c097` `e3dcf67900e` (upstream) | Merge upstream stablyai/orca main (e3dcf67900e) into the bots-first fork (**evil merge**, see above)                                   | 512 |

## Upstream relationship

- **Fork point:** upstream `f0d1fa861ee` (2026-11-29, "fix(mobile): open terminal More as an inline key dock (#52913)").
  - `main`'s first-parent chain leaves upstream there: the first parent of `f50dabe0773` (PR #5) is `f0d1fa861ee`.
  - The fork feature branches also start there: `git merge-base 74a0a479f71 upstream/main` = `f0d1fa861ee` (that is `[F01]`, the first fork commit, 2026-11-30), and the same holds for `dda17b8c097`.
- **Upstream syncs into `main`:** all on 2026-12-02, in stages so the daemon protocol bumps landed separately. In each row, "Upstream SHA reached" is `merge-base(merge, upstream/main)`.

| Order | PR / merge          | Upstream SHA reached                                          | Carry merge with the upstream parent                          |
| ----- | ------------------- | ------------------------------------------------------------- | ------------------------------------------------------------- |
| 1     | PR #5 `f50dabe0773` | `15e75d0feba` (2026-11-30, #53211)                            | branch head `cf4ad569a9c` (ws override) sits on `15e75d0feba` |
| 2     | PR #6 `aa8ef414363` | `c447ac7f632` (2026-11-30, #53243)                            | `9900fa2ba01`                                                 |
| 3     | PR #7 `40ba32097ae` | `6c2a5414e66` (2026-11-30, #53633, Rust daemon / protocol 66) | `0455d97b13b`                                                 |
| 4     | PR #8 `07707c4fb4b` | `0781542d9bf` (2026-11-30, #46270)                            | `3fd1ad428f1`                                                 |
| 5     | PR #1 `30b8de5c29c` | `e3dcf67900e` (2026-12-01, #54111)                            | via `0bce8e05ffc` and `6ff8c322748`                           |

- The fork feature branches got upstream through `6ff8c322748` (2026-12-01, to `e3dcf67900e`). Then `0bce8e05ffc` was merged into the Bots branch (`05970b5f1f1`) and the iPhone Duo branch (`d294a897f7f`), and on into Assistant (`66c9473ef4c`).
- **Latest upstream commit merged into `main`:** `e3dcf67900e` (2026-12-01). `git merge-base main upstream/main` = `e3dcf67900e`; `f0d1fa861ee..e3dcf67900e` is 512 commits.
- **`upstream/main` now:** `e8593440b9c` (2026-12-15, "perf(chat): reuse the open code block as a reply streams (#69669)").
  - `git rev-list --count main..upstream/main` = **6004**: `main` is 6004 upstream commits behind.
  - `upstream/main..main` = 448 fork-side commits, merges included.

## Unshipped sync branch `sync/upstream-20261213`

**Not merged into `main`; nothing here is shipped.** The branch tip is `e1e64860c9b` (2026-12-15) and the branch is checked out in another worktree. It starts at fork base `50ddd4a950e` (tag `sync-base-20261213`, the `main` of 2026-12-13, before the last three 2026-12-13 merges (`c2348adc283`, `80b58afa958`, `2581f86fa68`); the other two (`cb55d001a81`, `2b8a795787c`) are already on GitHub `main` at `50ddd4a950e`). It is 116 commits ahead of `main`.

Its plan lives in `docs/upstream-sync/2026-12-13/ledger.md` and `docs/upstream-sync/2026-12-13/fork-protection-map.md`, both only on that branch. `ledger.md` was added by `264749804e5` `[U01]`.

- **Frozen target:** upstream `907a322ad9f` (2026-12-13, #67320). The range `50ddd4a950e..907a322ad9f` is 5302 single-parent upstream commits on top of merge-base `e3dcf67900e`.
- **U-numbers:** the item IDs for this sync, approved on 2026-12-13 according to the ledger. Every sync commit ends its subject with `[Unn]`. `U01` is the inventory; `U02`..`U29` are one checkpoint each, with sub-steps such as `U21a`/`U21b`.
- **Tiers:** every upstream commit is classified by text overlap with fork hunks.
  - GREEN (3042 commits): no fork-touched or protected path.
  - YELLOW (1177): a protected path, with no hunk within 3 lines.
  - RED (1083): a hunk within 3 lines of a fork hunk, a delete/rename of a fork file, or a mandatory rule (auth-security, ratchet baseline, protocol version, native module, pnpm lock, CI, release config).
- **Checkpoints (`CPnnnn`):** one checkpoint per ledger unit (3436 checkpoints in total). GREEN runs are batched; each YELLOW or RED commit is its own checkpoint.
  - The branch applies each checkpoint as a merge "Merge upstream stablyai/orca <sha> (CPnnnn) into the sync branch". There are 29 such merges.
  - A docs commit "docs: record upstream checkpoint CPnnnn [Unn]" records each one.
  - Progress: `CP0001`..`CP0028` (`CP0020A`/`CP0020B` split). `CP0028` = ledger row 50 = upstream `8466ad5deb2` (#54156, 2026-12-01). That row was recorded as SKIPPED: a "partial skip", where upstream ancestry is kept but the fork behaviour is retained, as in `CP0017`.
  - So the branch has reached upstream `8466ad5deb2`, about 50 of 5302 rows. `git rev-list --count sync/upstream-20261213..upstream/main` = 5954.
- **Fork code changes on the branch:** besides the docs, it carries a few fork code commits that adapt the fork to upstream changes:
  - `5820e642474` `[U02]` (test fixture stub)
  - `69b7c37c4e5` `[U05]` (tidy-up rig paths)
  - `c6ee74146cf` `[U13]` (Windows-portable removal fixtures)
  - `3e06218acfe` `[U14]` (classify and gate `bots.chats.open` and `automation.cancelRun`)

  None of them is in `main`.

## Upstream-authored commits cherry-picked into `main`

All five landed in `main` through PR #15 (`92c4ac398aa`). Each was committed on 2026-12-03 by the fork, and has a different SHA from the upstream original. Each body has `(cherry picked from commit <upstream sha>)`. Checked with `git log upstream/main --grep="#N"`.

| PR     | Author        | In `main`     | In `upstream/main` | Subject                                                                            |
| ------ | ------------- | ------------- | ------------------ | ---------------------------------------------------------------------------------- |
| #54351 | Jinjing       | `0f5d1295f19` | `352560478e3`      | fix(usage): clarify Antigravity usage checking is off by default                   |
| #54408 | Kelvin Amoaba | `ae306c9ff0c` | `8ab71e14123`      | feat(antigravity): enable usage tracking by default                                |
| #54524 | Kelvin Amoaba | `b9ad9cdd578` | `c118f8a3667`      | fix(antigravity): guard usage polling on stored credentials and hidden status item |
| #54977 | Kelvin Amoaba | `adeb26c56e8` | `e6d56eda6b9`      | fix(mobile): automatically render all desktop usage providers in Home Usage tab    |
| #55247 | Kelvin Amoaba | `c64464fa39e` | `89e214cfd94`      | feat(antigravity): add Usage menu switcher and quiet session restarts              |

A future upstream sync will meet these again as upstream commits. Expect them to be no-ops or near no-ops.

## Fork commits that appear twice

`git log main ^upstream/main --no-merges --format=%s | sort | uniq -d` finds three duplicate subjects:

| Subject                                                                    | SHAs                                                                                                                   | Why two                                                                                                                      |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| chore(cloud): override ws to ^8.23.1 for GHSA-37g9-w4hg-h9qr               | `cf4ad569a9c` (on upstream `15e75d0feba`, PR #5 branch) / `eac0bec3c42` (parent of `550dbf3e030`, final-baseline line) | The same fix applied on two sync stage branches                                                                              |
| test(terminal): use a fixed status timestamp in agent-terminal-presence    | `219ff15845c` (on `0455d97b13b`, PR #7 branch) / `550dbf3e030` (on `eac0bec3c42`, merged by `0bce8e05ffc`)             | The same, on the launcher stage and on the final-baseline line                                                               |
| fix(mobile): clear the open portrait iPhone Duo's top edge on every screen | `3aadd51b0b3` (reverted by `7fee2e94ca2`) / `8b3297e61ed` (PR #2 branch)                                               | The revert says the patch is tracked on its own on `loadxf/iphone-duo-top-edge`; the shipped copy is `8b3297e61ed` via PR #2 |

## Unverified

- What the retained fork behaviour is for each skipped checkpoint on `sync/upstream-20261213`, apart from what is quoted above. The 98k-line ledger was read only at its head and in the `CP0028` commit.

## Other local refs

- `refs/fork-sync/upstream-main` is a local ref pointing at `e3dcf67900e` (the latest upstream commit merged into `main`; the ref file is dated 2026-12-01, the day of merge `6ff8c322748`; it has no reflog). Nothing in `src` or `config/scripts` on `main` creates or reads it, so what created it is not recorded. It is not in a fresh clone; it marks the upstream sync point only by convention.
