# Orca Blue fork bible

Entry point. Orca Blue is our fork (`B:/orca`, GitHub `loadxf/orca`) of stock Orca (`stablyai/orca`). This document and the files under `docs/fork-bible/` record every change the fork carries, why it was made and how, in enough detail to re-apply the set to a fresh upstream Orca. The set is about 12,600 lines including the appendices (about 7,900 excluding the copied protection map and the generated appendices A and B), so it is split by area; this file is the index, the replay guide and the proof of coverage.

Snapshot: local `main` at `223b48c0bf4` (2026-12-13), upstream `upstream/main` at `e8593440b9c` (2026-12-15). Everything described as shipped is on local `main`. Local `main` is ahead of GitHub `loadxf/orca` `main` (`50ddd4a950e`, 2026-12-13) by 23 commits: the three merges of 2026-12-13 after `50ddd4a950e` (`c2348adc283`, `80b58afa958`, `2581f86fa68`) and their 20 non-merge commits (F16 Willy mascot and Recents/avatar fixes, native-avatar compatibility, all of area 14 owner-chat parity and bot offers). Those are local-only until pushed. The 15 sea-creature mascots and the Needs you cards (`cb55d001a81`, `2b8a795787c`) are already on GitHub. Work on other branches is not shipped and is described only in [16](fork-bible/16-in-flight-not-in-main.md).

## 1. Summary

| Item | Value |
|---|---|
| Upstream | `stablyai/orca`, remote `upstream` (push disabled), pinned `e8593440b9c` |
| Original fork point | upstream `f0d1fa861ee` (2026-11-29); first fork commit `74a0a479f71` (2026-11-30, `[F01]`) |
| Upstream syncs merged into `main` | five stages on 2026-12-02 (PRs #5, #6, #7, #8, #1) up to `e3dcf67900e` (2026-12-01); the 512-commit merge `6ff8c322748` is the only merge with hand-edited content (22 files) |
| Latest upstream commit in `main` / merge base | `e3dcf67900e`; `main` is 6004 upstream commits behind `e8593440b9c` |
| Fork-side commits | 448: 413 non-merge + 35 merge. Date range 2026-11-30 to 2026-12-13 |
| Authors | 408 `loadxf`; 5 are upstream-authored cherry-picks (#54351, #54408, #54524, #54977, #55247) carried under different SHAs |
| Net diff versus the merge base | 1,885 files: 696 added, 1,009 modified, 165 deleted, 15 renamed; +80,822 / -14,250 lines |
| Areas | 15 shipped areas, plus in-flight (16) and merges/syncs (17) |
| Not in `main` | 18 local branches and the unshipped `sync/upstream-20261213`; see 16 |

What Orca Blue is, in one paragraph: stock Orca plus (a) **Bots**: bot chats filed under projects, per-bot caller tokens, project settings, hierarchy, handovers, a project room, per-bot skills/plugins/rules, memory sharing and a file fence; (b) **Willy**, the owner's personal assistant: a protected bot with ask-first approvals, outside-chat isolation, review and routines, and verified owner turns; (c) a redesigned **phone app** (Claude-style menu, Duo layouts, chat actions); (d) desktop chat UX (conditions, Finalize Chat, Switch provider, Get status, suggested replies, density); (e) **15 sea-creature mascots plus Willy's F16**; (f) clickable **Needs you** cards; (g) the Orca Pixel artwork on a blue background; (h) a 54-bug audit and security fixes; and (i) build, CI and dependency changes.

### Identity: what "Orca Blue" is and is not

Verified in [15](fork-bible/15-build-ci-packaging-ratchets.md): the fork **did not** change the app identity. `appId` (`com.stablyai.orca`), `productName` (`Orca`), the user-data folder, code signing, the URL protocol and the mobile app name and Android package are all unchanged from upstream.

- **Side by side:** default packaged desktop installs of the fork and of stock Orca collide (same app identity, same data folders), so they cannot be installed together. Dev builds and runs with an isolated user-data path are separate. The iOS TestFlight app `com.loadxf.orca.mobile` installs beside stock `com.stably.orca.mobile`; only the `orca://` URL scheme overlaps.
- **Auto-update:** desktop auto-update still points at stock Orca's feed (GitHub `stablyai/orca` releases). An installed fork build will offer to update to stock Orca. Nothing in the fork changes the update channel.
- **Android and cloud hosts:** the Android package `dev.orca.app` is unchanged, so a fork Android build replaces stock Orca on a phone and cannot sit beside it. The fork still talks to stock cloud hosts (`relay.onorca.dev`, `login.onorca.dev`, `push.onorca.dev`, `share.onorca.dev`); the relay fixes in [11](fork-bible/11-audit-and-security-fixes.md) under `cloud/apps/relay*` are not live for fork users unless the fork hosts its own relay.
- **What differs:** the artwork (Orca Pixel on blue `#0d62ff`), the Expo owner/project, and the TestFlight-only iOS bundle id.

To make a fresh Orca "Orca Blue" you apply the artwork, mobile config and everything below; nothing renames the app.

## 2. Replay guide

### 2.1 Baselines and the order that works (dry-run proven)

The fork's commits were written in two bases. Appendix A order assumes this, so do not cherry-pick all 413 onto `e3dcf67900e`:

1. Start at upstream `f0d1fa861ee` (fork point, 2026-11-29). Cherry-pick the first 100 non-merge commits (Appendix A rows 1-100, ending at `dda17b8c097` `[B50]`; these are the commits dated 2026-11-30 and the `[F01]`..`[B50]` items).
2. Merge upstream `e3dcf67900e` (2026-12-01; 512 commits). Resolve with the table in [17](fork-bible/17-merges-and-upstream-sync.md): 13 conflicted files take the merge `6ff8c322748` resolution; 9 further files carry hand edits that git does not conflict on (listed in 17). Result tree must equal `6ff8c322748`.
3. Cherry-pick the remaining 313 non-merge commits in Appendix A order, with these rules: the five upstream-authored cherry-picks (`0f5d1295f19`, `ae306c9ff0c`, `b9ad9cdd578`, `adeb26c56e8`, `c64464fa39e`) ARE needed on this base (none of their upstream originals is an ancestor of `e3dcf67900e`); on a base that already contains them (any newer upstream) skip them. Also reconcile or skip `cf4ad569a9c`/`eac0bec3c42` and `670de24c092` on a newer base: they are hand ports of upstream `3bc95e9d4f5` (#54377), which is in `upstream/main` but not in `e3dcf67900e`, and will conflict or duplicate there. Duplicate/revert groups: apply one copy of each pair (`cf4ad569a9c`/`eac0bec3c42`, `219ff15845c`/`550dbf3e030`) and expect the second to be empty; for the iPhone Duo top-edge fix (`3aadd51b0b3`, revert `7fee2e94ca2`, identical `8b3297e61ed`) the net state is the patch applied ONCE, so omit the revert `7fee2e94ca2`. Disable `rerere` or clear `rr-cache` first. After replay, rewrite the commit-SHA pin in `.gitleaksignore` (it names `408e92013ad`, the audit commit's SHA) to the new SHA of that commit, or Gitleaks fails.
4. Only then merge newer upstream. Upstream `e8593440b9c` is 6,004 commits ahead of `e3dcf67900e`. Use the sync branch's ledger and [Appendix C](fork-bible/appendix-c-fork-protection-map.md) as the conflict map (see 2.3).

**The table below has NOT been dry-run.** Only the cherry-pick order in steps 1-4 above is proven. The by-hand order is a best-effort guide derived from the area dependency notes; it has real exceptions (listed under the table). Prefer the cherry-pick path. Areas 08, 09 and 10 are one interleaved step because they edit each other's files (area-08 commits edit 20 files area-09 commits create, and area-09 commits edit 13 files area-08 commits create).

| Step | Area | Needs | Verify (run after the step) |
|---|---|---|---|
| 0 | [15](fork-bible/15-build-ci-packaging-ratchets.md) dependency overrides, ws/tar patches, `pnpm-workspace.yaml`, bench scripts, artwork, config baselines | none | `pnpm install`, `pnpm audit`, `pnpm typecheck` |
| 1 | [01](fork-bible/01-foundation-fork-store.md) fork English catalog, commit-id check, fork store | 0 | catalog and fork-store tests; `pnpm check:fork-commits` (fork branches only) |
| 2 | [02](fork-bible/02-bots-sidebar-chats.md) first part: B01-B04 (chat condition, filing under a project; `bot-chat-projects.ts`, `bot-chat-project-handlers.ts` are created by B02 `3cf6670122c`) | 1 | sidebar tree tests |
| 3 | [03](fork-bible/03-bots-callers-projects-handover.md) caller tokens and grants (B14-B16), shared change signal B20 `d2716d85e48` (edits the B02 files, so it must follow step 2) | 2 | caller-token and gated-method tests |
| 4 | [02](fork-bible/02-bots-sidebar-chats.md) remainder (B05-B13, B17-B19; `a3b8966415d` only after B20/B21) | 2, 3 | sidebar tests, `bots.*` group tests |
| 5 | [03](fork-bible/03-bots-callers-projects-handover.md) rest: computers, project settings, Join card, hierarchy, handovers, room | 3, 4 | project/handover/room tests |
| 6 | [04](fork-bible/04-bots-agent-config-memory-fencing.md) rules, skills, plugins, memory sharing, file fence, model switch | 3, 5 | fence, memory, continue-with-model tests |
| 7 | [05](fork-bible/05-pairing-and-assistant-core.md) pairing, assistant core | 1-6 | owner-rule, assistant catalog, ask-store tests |
| 8 | [06](fork-bible/06-assistant-asks-safety.md), then [07](fork-bible/07-assistant-review-routines.md) | 7 | ask-classification, always-allow, review, routine tests |
| 9 | [08](fork-bible/08-desktop-chat-ux.md), [09](fork-bible/09-mobile-app.md) and [10](fork-bible/10-usage-artifacts-worker-chats.md), interleaved by commit date (split the multi-feature commit `bff026dadf7`; 10 section 11 `6cf66411866` needs step 7; the bundle-cap commits `943aa88e3a6`, `64fc8962adc`, `8e03bc84d6f` must be in before `pnpm build:mobile-web`) | 6-8 | renderer tests for chat actions and sidebar; `cd mobile && pnpm test && pnpm typecheck`; `pnpm build:mobile-web` (fails before the caps are applied); usage, artifact and worker-chat tests |
| 10 | [12](fork-bible/12-mascots-avatars.md) mascots and [13](fork-bible/13-needs-you-cards.md) Needs you cards (raises the cap again) | 9 | mascot, Slack-icon, card tests; bundle verifier |
| 11 | [14](fork-bible/14-willy-owner-authority.md) Willy owner authority and bot offers | 7, 8, 10 | bot-offer and owner-turn tests, merged RPC test |
| 12 | [11](fork-bible/11-audit-and-security-fixes.md) audit and 2026-12-13 security fixes; last, it touches files from every earlier step | all | full `pnpm typecheck && pnpm test` |

Exceptions to the by-hand order (commit-to-file map; apply each together with the later area it touches, or use the cherry-pick path): in area 15 (step 0), `48a1eb4eaf3` edits three test files created by the audit commit `408e92013ad` (area 11, last step), `09be95310ec` edits an area-07 test, `943aa88e3a6` edits area-09 files and `64fc8962adc` edits area-08 files; the config baselines are changed by `a592d9bf56b`, `0a46cc106ae`, `408e92013ad` and `9b159ad661e`, none of which is step-0 work. Area 10's `8d0dfa03f0f`, `ed6567022f0` and `4586b42da2a` edit area-09 files. `def910903f2` (area 02) needs area-09 files; `56b1ca6d6fd` (area 01) needs files from areas 05, 06 and 07; `38a129ff717` (area 05) needs 06 and 07; `37eb8c4c856` (area 04) needs 07; `cc4fd5ceb12` (area 03) needs 04.

Conflict hot spots with upstream (each area file lists its own; these recur): `workspace-process-listing.ts` (re-indentation conflicts three times in the dry run), `bot-structured-session-wiring.ts`, `bot-chat-session.ts`, `bot-preamble.ts`, `agent-launch.ts` (at its line cap; put new checks in `agent-launch-surfaces.ts`), `dispatcher.ts`, `bots-caller-gates.ts`, `BotSettingsRoot.tsx`, the sidebar row models, `StructuredAgentSessionPaneOverlayLayer.tsx`, the usage-limit card files (upstream deleted `NativeChatUsageLimitRow.tsx`), `service-standalone-usage-fetch.ts` (the fork deleted upstream's `service-muse-usage-fetch.ts`), and the mobile web bundle config.

Standing rules the fork added that every replay step must respect: every new RPC method must be classified by the assistant ask-first table (a catalog test fails otherwise, intentionally); every new read path that returns chat or memory content must call the memory-sharing asserts; every fork method in the `bots.` group must keep that prefix so the lazy loader finds it.

### 2.2 Dry-run result (cherry-pick replay, 2026-12-15)

Run in throwaway detached worktrees outside the Orca workspaces (since removed; no branches created; `B:/orca` status unchanged). No installs or builds.

| Run | Base | Commits | Result |
|---|---|---|---|
| A (as first specified) | `e3dcf67900e` | Appendix A in order | 51 applied cleanly, 11 after mechanical conflict fixes, stopped at commit 63 `10553f30fd9` `[B48]` (non-mechanical: needs upstream #53104's usage-limit layout; on `main` it works only because merge `6ff8c322748` hand-edited `NativeChatUsageLimitCard.tsx` and the context file). 16 minutes. 11 conflicts, all from replaying pre-merge fork commits onto the post-merge base |
| B (the guide in 2.1) | `f0d1fa861ee` | rows 1-100 | 100 of 100 applied with no conflict; resulting tree equals the tree of `dda17b8c097` exactly |
| B2 | B + `git merge e3dcf67900e` | the merge | 13 conflicted files and 9 hand-edit files, resolved by taking the `6ff8c322748` version of those 22 paths; the resulting tree object equals `6ff8c322748`'s (`b6610e3dd9eb`) |
| B3 | B2 | rows 101-413 (313 commits) | 0 conflicts: 310 applied, 3 empty duplicates skipped (`8b3297e61ed`, `cf4ad569a9c`, `219ff15845c`). The final tree differs from local `main` (`223b48c0bf4`) in 2 files only (`OrcaReservedRegionsModule.swift`, `OrcaWindowControlsInsetSubscriber.swift`), because Appendix A order applies the Duo revert `7fee2e94ca2` after the duplicate was skipped; omitting the revert (or checking those two files out from `main`) makes the tree identical to `main`'s (checked: the leftover diff equals the revert's inverse) |

Run A conflicts, for the record (all fork commits written against the pre-merge base): `f2deb52a909` (`WorktreeContextMenuPopup.tsx`: kept upstream's delete-shortcut import, dropped the hand-to-bot import), `246baf5fdf9` (`bot-sidebar-older-chats-claims.test.ts`), `5cd9c169723` (`MobileAgentListRows.tsx`: combined the stale guard with `readDoneIsQuiet`), `c8317bdc594` (`bot-preamble.ts` import), `50002b783d4` (`journal-storage-bot-schema.ts` field), `b98e1391e8f` (`bot-request-send.ts` `args.from` plus `chain.projectId`), `bb68a5ffe95` (`bot-status-note.test.ts`), `8a306f86c65`, `b7ebc855c83`, `b5487ccdb30` (`workspace-process-listing.ts` re-indent), `e6c9ef55982` (`agent-conversation-methods.ts`, `ai-vault.ts`), then the hard stop at `10553f30fd9`. Run B/B2 show that replaying on the correct base removes all of them; the 22 merge-resolution paths are the only hand work.

Not proven: that the replayed tree builds or passes tests (no install/build was run), and replay onto any base newer than `e3dcf67900e`.

### 2.3 Upstream sync ledger and protection map

The unmerged branch `sync/upstream-20261213` (tip `e1e64860c9b` at the section 16 snapshot) holds `docs/upstream-sync/2026-12-13/ledger.md` (every upstream commit classified GREEN/YELLOW/RED against fork hunks, 5,302 commits to `907a322ad9f`) and `docs/upstream-sync/2026-12-13/fork-protection-map.md`. The map is copied verbatim into [Appendix C](fork-bible/appendix-c-fork-protection-map.md) so it survives if that branch is removed. The ledger (about 98k lines) is not copied; it lives only on that branch. The map was generated from `50ddd4a950e`, so it predates the last 23 `main` commits; protect area 14 (owner authority) and the F16/avatar files by hand.

## 3. Area files

| File | Area | Commits |
|---|---|---|
| [01](fork-bible/01-foundation-fork-store.md) | Fork English catalog, commit-id check, per-profile fork store | 9 |
| [02](fork-bible/02-bots-sidebar-chats.md) | Bots sidebar and chats | 23 |
| [03](fork-bible/03-bots-callers-projects-handover.md) | Caller tokens, projects, hierarchy, handover, project room | 41 |
| [04](fork-bible/04-bots-agent-config-memory-fencing.md) | Agent rules, skills, plugins, memory sharing, file fence, model switch | 52 |
| [05](fork-bible/05-pairing-and-assistant-core.md) | Pairing owner rule, assistant core | 36 |
| [06](fork-bible/06-assistant-asks-safety.md) | Assistant ask-first safety | 38 |
| [07](fork-bible/07-assistant-review-routines.md) | Assistant review, routines, search | 36 |
| [08](fork-bible/08-desktop-chat-ux.md) | Desktop chat UX | 36 |
| [09](fork-bible/09-mobile-app.md) | Mobile app | 53 |
| [10](fork-bible/10-usage-artifacts-worker-chats.md) | Usage, artifacts, worker chats, upstream cherry-picks | 20 |
| [11](fork-bible/11-audit-and-security-fixes.md) | 54-bug audit and security fixes | 9 |
| [12](fork-bible/12-mascots-avatars.md) | Mascots and avatars | 15 |
| [13](fork-bible/13-needs-you-cards.md) | Needs you cards | 4 |
| [14](fork-bible/14-willy-owner-authority.md) | Willy owner authority, bot offers | 9 |
| [15](fork-bible/15-build-ci-packaging-ratchets.md) | Build, packaging, CI, ratchets, identity | 32 |
| [16](fork-bible/16-in-flight-not-in-main.md) | In flight / not in main | 0 (not shipped) |
| [17](fork-bible/17-merges-and-upstream-sync.md) | Merges and upstream sync | 35 merges |

Each feature in 01-15 has What, Why, How, Tests, Commits, Removals/upstream behaviour altered, and Gotchas. Commit counts are by owning section; a commit may be cited elsewhere too.

## 4. Removals and upstream behaviour changed

Collected in [removals-and-behaviour-changes.md](fork-bible/removals-and-behaviour-changes.md). Headline items: the "Hand to bot…" and "Hand off" entry points are unreachable; the Home chat name/pin/glyph and "New Home Chat" are gone; the "only chats with an open tab" sidebar filter is gone; upstream's pairing offers need a window click; upstream's owner check is replaced by the marked-device rule on window hosts; agents lose access to gated `bots.*`/memory/transcript methods without a valid caller token; the 20 stock mascots (A1..T1) and their art are deleted in favour of F01-F16; stock Orca's worktree-menu "hand to bot" item is dropped in the `6ff8c322748` resolution; upstream's `service-muse-usage-fetch.ts` is folded into `service-standalone-usage-fetch.ts`.

## 5. Build, packaging, CI and test ratchets

See [15](fork-bible/15-build-ci-packaging-ratchets.md): `ws` 8.23.1 and `tar` 8.0.2 overrides with patches (`config/patches/ws@8.23.1.patch`, `node-gyp@12.4.0.patch`), `cross-spawn`, the `check:fork-commits` and `bench:startup:budget` / `bench:terminal` scripts, `config/electron-builder.config.cjs` (adds the `bot-slack-icons` extra resource), main-process baselines (`config/main-*-baseline.txt`), the mobile web bundle caps (raised by 12 KiB, 13,000,704 to 13,012,992 bytes, for Needs you cards: [13](fork-bible/13-needs-you-cards.md)), Expo/EAS TestFlight profile (`mobile/eas.json`), `.gitleaksignore` entries for two relay test fixtures, and the pre-sync test gates. The `config/main-*-baseline.txt` ratchets, build scripts and patches the fork touched are tabulated in section 15. The "advisory slop-killer CI check" named in the tracker was not found in any ref ([16](fork-bible/16-in-flight-not-in-main.md)).

## 6. In flight / not in main

[16-in-flight-not-in-main.md](fork-bible/16-in-flight-not-in-main.md) is one frozen snapshot (2026-12-15 10:18:54 UTC) with each branch's tip SHA and ahead/behind counts, stacking, purpose, worktree clean/dirty flags, `stash@{0}` and the tracker-title mapping. Branches under active work (`111-willy-owner-authority`, the `114-*` stack, `willy-get-status-sweeps`, `sync/upstream-20261213`) keep moving after the snapshot; re-run the commands in that file for current state. Section 16 also records that the "stuck tool-less bot chats" fix exists on `114-chat-owner-turn`, and that `fix-win-codex-config-warning` is an empty, never-used branch (no Windows Codex config fix exists in the repo).

## 7. Appendices

- [Appendix A: every non-upstream commit](fork-bible/appendix-a-commits.md): 413 non-merge rows plus 35 merges, each mapped to its section.
- [Appendix B: every changed file](fork-bible/appendix-b-files.md): 1,885 paths with status and section(s).
- [Appendix C: fork protection map](fork-bible/appendix-c-fork-protection-map.md) (copied from the sync branch).
- [Unverified items, all sections](fork-bible/unverified-all.md).
- [Removals and behaviour changes](fork-bible/removals-and-behaviour-changes.md).
- Coverage scripts: [check-coverage.sh](fork-bible/check-coverage.sh) and [check-prose-coverage.py](fork-bible/check-prose-coverage.py).

### Coverage proof (reproducible)

Commit list commands (pinned `upstream/main` = `e8593440b9c`; merge base `e3dcf67900e`):

```
git log --no-merges --format=%h main ^upstream/main | wc -l      # 413
git log --merges    --format=%h main ^upstream/main | wc -l      # 35
git diff --name-status -M upstream/main...main | wc -l           # 1885
```

One script runs all checks: `bash docs/fork-bible/check-coverage.sh` from the repo root (exit 0 only if everything passes). It checks that every non-merge SHA and every merge SHA is in Appendix A, every changed path is in Appendix B, every non-merge SHA is cited in a section file, and (via `check-prose-coverage.py`) that every non-merge commit is described in prose in its owning numbered section: its SHA sits in a `##` feature section (not Coverage/Unverified) that has a `**What**` paragraph and more than 500 characters of non-table text excluding the Commits line. The owning section is the one Appendix A names for the commit.

Limits of the prose check: it is a mechanical proxy. A commit counts when its SHA is on a prose line of at least 12 words (SHAs and markup removed) inside a feature section with a `**What**` paragraph in the owning file; table rows, `**Commits**` lines and bare SHA bullets never count. Remaining limits, not closed on purpose: a wrapped second line of a `**Commits**` paragraph, a bulleted or indented `- **Commits**:` line, an unbolded `Commits:` line, and any line of 12 or more words that merely names the SHA (SHA plus filler, or a list of SHAs) still pass. The last review found no commit that passes only on a wrapped Commits continuation; 20 commits pass only on a Gotchas, Tests or Removals line (4 of them on a passing mention: `56b1ca6d6fd`, `bae2b6a633b`, `e6834d2f48c`, `9f643731dfa`); none is undescribed. It proves the SHA sits in a sentence of the right size in the right section; it cannot prove the sentence is accurate or that the commit's behaviour is fully covered. History: the first version (a SHA anywhere in a section with a What paragraph and 500 characters) passed 413 of 413 but could be satisfied by a Commits line; the 12-word version first measured 220 of 413, and the missing clauses were then written.

Result at the final commit: 413 of 413 non-merge commits, 35 of 35 merges, 1,885 of 1,885 paths, 0 uncited, 413 of 413 described in prose; exit 0 (see the report for the transcript). Five paths changed only by merge resolution (no non-merge commit touches them) are assigned to 17: `src/main/bots/bot-mail-chat.performance.test.ts`, `src/main/startup/main-process-ready.ts`, the two `native-chat/usage` files, `src/shared/bots/bot-sidebar-tree.test.ts`. `mobile/src/home/menu/recent-chats.test.ts` is owned by [09](fork-bible/09-mobile-app.md): it was added by `a038db99b92` (phone Recents lists main chats only), not by `def910903f2`.

## 8. Unverified (whole bible)

Per-section lists are in [unverified-all.md](fork-bible/unverified-all.md). Gaps that affect replay:

- The cherry-pick replay was proven at the tree level (section 2.2); no install, typecheck, build or test run was done on the replayed tree. Statements about tests come from file names, commit stats and reading the code.
- Design documents the code cites as "Plan x.y" / "Decision n" are not in the repo; "Why" entries rest on commit messages, code comments and PRs #1-#20, and say "Reason not recorded" where nothing exists.
- The 54-bug audit has no recorded list; [11](fork-bible/11-audit-and-security-fixes.md) derives 59 rows from the diff and cannot match them one-to-one to the audit's 54 items.
- Mascot source art and the FAS-03 picture are binary assets with no recorded source; image sizes come from commit messages.
- Mobile work was tested only on an Android emulator per the PRs; no real iPhone, Duo or tablet test is recorded.
- Tracker title not found anywhere in the repo: the advisory slop-killer CI check (`slop_scan.py --changed`, `slop_ast.py --changed`); the all-refs re-search in the 16 snapshot was cut short.
- Uncommitted work in other worktrees is flagged clean/dirty only, not read; the sync ledger (about 98k lines) was read only at its head.
- Section 16 is a point-in-time snapshot; unmerged branches have moved since.
- Several area files note individual functions, constants or test bodies they did not read in full.
