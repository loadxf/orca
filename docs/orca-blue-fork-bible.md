# Orca Blue fork bible

Entry point. Orca Blue is our fork (`B:/orca`, GitHub `loadxf/orca`) of stock Orca (`stablyai/orca`). This document and the files under `docs/fork-bible/` record every change the fork carries, why it was made and how, in enough detail to re-apply the set to a fresh upstream Orca. The set is about 5,500 lines, so it is split by area; this file is the index, the replay guide and the proof of coverage.

Snapshot: local `main` at `223b48c0bf4` (2026-12-13), upstream `upstream/main` at `e8593440b9c` (2026-12-15). Everything described as shipped is on local `main`. Local `main` is ahead of GitHub `loadxf/orca` `main` (`50ddd4a950e`, 2026-12-13) by the five merges of 2026-12-13 listed in section 17 (avatars/needs-you cards/native-avatar, owner-chat parity); those 2026-12-13 changes are local-only until pushed. Work on other branches is not shipped and is described only in [16](fork-bible/16-in-flight-not-in-main.md).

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
| Not in `main` | 16 local branches and the unshipped `sync/upstream-20261213`; see 16 |

What Orca Blue is, in one paragraph: stock Orca plus (a) **Bots**: bot chats filed under projects, per-bot caller tokens, project settings, hierarchy, handovers, a project room, per-bot skills/plugins/rules, memory sharing and a file fence; (b) **Willy**, the owner's personal assistant: a protected bot with ask-first approvals, outside-chat isolation, review and routines, and verified owner turns; (c) a redesigned **phone app** (Claude-style menu, Duo layouts, chat actions); (d) desktop chat UX (conditions, Finalize Chat, Switch provider, Get status, suggested replies, density); (e) **15 sea-creature mascots plus Willy's F16**; (f) clickable **Needs you** cards; (g) the Orca Pixel artwork on a blue background; (h) a 54-bug audit and security fixes; and (i) build, CI and dependency changes.

### Identity: what "Orca Blue" is and is not

Verified in [15](fork-bible/15-build-ci-packaging-ratchets.md): the fork **did not** change the app identity. `appId` (`com.stablyai.orca`), `productName` (`Orca`), the user-data folder, the update feed, code signing, the URL protocol and the mobile app name and Android package are all unchanged from upstream. Consequence: a fork install and a stock install share an app identity and data folders, so they cannot sit side by side. What differs is the artwork (Orca Pixel on blue `#0d62ff`), the Expo owner/project, and a TestFlight-only iOS bundle id `com.loadxf.orca.mobile`. To make a fresh Orca "Orca Blue" you apply the artwork, mobile config and everything below; nothing renames the app.

## 2. Replay guide

There are two ways to replay. The faithful one: cherry-pick the 413 non-merge commits in the order of Appendix A (it is chronological and already encodes every dependency); apply the fork's resolutions for `6ff8c322748` (section 17) when you meet the upstream tree that already contains `e3dcf67900e`. The feature-level one: follow the area files in this order, because later areas edit the files earlier areas create.

| Step | Area | Needs | Verify (run after the step) |
|---|---|---|---|
| 0 | [15](fork-bible/15-build-ci-packaging-ratchets.md) dependency overrides, ws/tar patches, `pnpm-workspace.yaml`, bench scripts, artwork | none | `pnpm install`, `pnpm audit`, `pnpm typecheck` |
| 1 | [01](fork-bible/01-foundation-fork-store.md) fork English catalog, commit-id check, fork store | 0 | `pnpm check:fork-commits` (fork branches only), fork-store and catalog tests |
| 2 | [03](fork-bible/03-bots-callers-projects-handover.md) first part: caller tokens and grants (B14-B16), shared change signal (B20) | 1 | caller-token and gated-method tests |
| 3 | [02](fork-bible/02-bots-sidebar-chats.md) sidebar/chat behaviours (B01-B13, B17-B19); `a3b8966415d` only after B20/B21 | 1, 2 | sidebar tree tests, `bots.*` group tests |
| 4 | [03](fork-bible/03-bots-callers-projects-handover.md) rest: computers, project settings, Join card, hierarchy, handovers, room | 2, 3 | project/handover/room tests |
| 5 | [04](fork-bible/04-bots-agent-config-memory-fencing.md) rules, skills, plugins, memory sharing, file fence, model switch | 2, 4 | fence, memory and continue-with-model tests |
| 6 | [05](fork-bible/05-pairing-and-assistant-core.md) pairing, assistant core | 1-5 | owner-rule, assistant catalog and ask-store tests |
| 7 | [06](fork-bible/06-assistant-asks-safety.md), then [07](fork-bible/07-assistant-review-routines.md) | 6 | ask-classification, always-allow, review and routine tests |
| 8 | [10](fork-bible/10-usage-artifacts-worker-chats.md) usage, artifacts, worker chats (skip the five upstream cherry-picks if the base already has them) | 5 | usage, artifact and worker-chat tests |
| 9 | [08](fork-bible/08-desktop-chat-ux.md) desktop chat UX (split the multi-feature commit `bff026dadf7`) | 5-7, 10 | renderer tests for chat actions and sidebar |
| 10 | [09](fork-bible/09-mobile-app.md) mobile app; needs the desktop RPCs from steps 2-9 | 2-9 | `cd mobile && pnpm test && pnpm typecheck`, `pnpm build:mobile-web` |
| 11 | [12](fork-bible/12-mascots-avatars.md) mascots, then [13](fork-bible/13-needs-you-cards.md) Needs you cards (raises the phone bundle cap) | 8-10 | mascot, Slack-icon and card tests; bundle verifier |
| 12 | [14](fork-bible/14-willy-owner-authority.md) Willy owner authority and bot offers | 6, 7, 11 | bot-offer and owner-turn tests, merged RPC test |
| 13 | [11](fork-bible/11-audit-and-security-fixes.md) audit fixes and 2026-12-13 security fixes; last, because it touches files from every earlier step | all | full `pnpm typecheck && pnpm test` |

Conflict hot spots with upstream (each area file lists its own; these recur): `bot-structured-session-wiring.ts`, `bot-chat-session.ts`, `bot-preamble.ts`, `agent-launch.ts` (at its line cap, put new checks in `agent-launch-surfaces.ts`), `dispatcher.ts`, `bots-caller-gates.ts`, `BotSettingsRoot.tsx`, the sidebar row models and `StructuredAgentSessionPaneOverlayLayer.tsx`, the usage-limit card files, `service-standalone-usage-fetch.ts` (the fork deleted upstream's `service-muse-usage-fetch.ts`), and the mobile web bundle config. The unmerged `sync/upstream-20261213` branch already worked through 28 upstream checkpoints; its ledger classifies upstream commits by overlap and is the best map of future conflicts.

Standing rules the fork added that every replay step must respect: every new RPC method must be classified by the assistant ask-first table (a catalog test fails otherwise, intentionally); every new read path that returns chat or memory content must call the memory-sharing asserts; every fork method in the `bots.` group must keep that prefix so the lazy loader finds it.

## 3. Area files

| File | Area | Commits |
|---|---|---|
| [01](fork-bible/01-foundation-fork-store.md) | Fork English catalog, commit-id check, per-profile fork store | 8 |
| [02](fork-bible/02-bots-sidebar-chats.md) | Bots sidebar and chats | 22 |
| [03](fork-bible/03-bots-callers-projects-handover.md) | Caller tokens, projects, hierarchy, handover, project room | 41 |
| [04](fork-bible/04-bots-agent-config-memory-fencing.md) | Agent rules, skills, plugins, memory sharing, file fence, model switch | 51 |
| [05](fork-bible/05-pairing-and-assistant-core.md) | Pairing owner rule, assistant core | 36 |
| [06](fork-bible/06-assistant-asks-safety.md) | Assistant ask-first safety | 38 |
| [07](fork-bible/07-assistant-review-routines.md) | Assistant review, routines, search | 36 |
| [08](fork-bible/08-desktop-chat-ux.md) | Desktop chat UX | 35 |
| [09](fork-bible/09-mobile-app.md) | Mobile app | 47 |
| [10](fork-bible/10-usage-artifacts-worker-chats.md) | Usage, artifacts, worker chats, upstream cherry-picks | 20 |
| [11](fork-bible/11-audit-and-security-fixes.md) | 54-bug audit and security fixes | 9 |
| [12](fork-bible/12-mascots-avatars.md) | Mascots and avatars | 15 |
| [13](fork-bible/13-needs-you-cards.md) | Needs you cards | 4 |
| [14](fork-bible/14-willy-owner-authority.md) | Willy owner authority, bot offers | 9 |
| [15](fork-bible/15-build-ci-packaging-ratchets.md) | Build, packaging, CI, ratchets, identity | 42 |
| [16](fork-bible/16-in-flight-not-in-main.md) | In flight / not in main | 0 (not shipped) |
| [17](fork-bible/17-merges-and-upstream-sync.md) | Merges and upstream sync | 35 merges |

Each feature in 01-15 has What, Why, How, Tests, Commits, Removals/upstream behaviour altered, and Gotchas. Commit counts are by owning section; a commit may be cited elsewhere too.

## 4. Removals and upstream behaviour changed

Collected in [removals-and-behaviour-changes.md](fork-bible/removals-and-behaviour-changes.md). Headline items: the "Hand to bot…" and "Hand off" entry points are unreachable; the Home chat name/pin/glyph and "New Home Chat" are gone; the "only chats with an open tab" sidebar filter is gone; upstream's pairing offers need a window click; upstream's owner check is replaced by the marked-device rule on window hosts; agents lose access to gated `bots.*`/memory/transcript methods without a valid caller token; the 20 stock mascots (A1..T1) and their art are deleted in favour of F01-F16; stock Orca's worktree-menu "hand to bot" item is dropped in the `6ff8c322748` resolution; upstream's `service-muse-usage-fetch.ts` is folded into `service-standalone-usage-fetch.ts`.

## 5. Build, packaging, CI and test ratchets

See [15](fork-bible/15-build-ci-packaging-ratchets.md): `ws` 8.23.1 and `tar` 8.0.2 overrides with patches (`config/patches/ws@8.23.1.patch`, `node-gyp@12.4.0.patch`), `cross-spawn`, the `check:fork-commits` and `bench:startup:budget` / `bench:terminal` scripts, `config/electron-builder.config.cjs` (adds the `bot-slack-icons` extra resource), main-process baselines (`config/main-*-baseline.txt`), the mobile web bundle caps (raised by 12 KiB, 13,000,704 to 13,012,992 bytes, for Needs you cards: [13](fork-bible/13-needs-you-cards.md)), Expo/EAS TestFlight profile (`mobile/eas.json`), `.gitleaksignore` entries for two relay test fixtures, and the pre-sync test gates. The "advisory slop-killer CI check" named in the tracker was not found in any ref ([16](fork-bible/16-in-flight-not-in-main.md)).

## 6. In flight / not in main

[16-in-flight-not-in-main.md](fork-bible/16-in-flight-not-in-main.md): per branch, purpose, commits ahead/behind, stacking, uncommitted-only work, and which tracker titles map to which branch. Summary: 15 of the local branches named in the tracker are already merged into `main`; unmerged work is `108-chat-tab-close`, `111-willy-owner-authority`, the `114-*` stack, `fix-chat-row-overlap`, `local-orca-task-workspace`, `project-room-add-bots` and its review branches, `review-navigation-94`, `soul-approval-card-89`/`review-soul-approval-90`, `willy-get-status-sweeps`, and `sync/upstream-20261213`. Three worktrees hold uncommitted changes that exist nowhere else (`111-willy-owner-authority`, `114-chat-owner-turn`, `upstream-sync-20261213`).

## 7. Appendices

- [Appendix A: every non-upstream commit](fork-bible/appendix-a-commits.md): 413 non-merge rows plus 35 merges, each mapped to its section.
- [Appendix B: every changed file](fork-bible/appendix-b-files.md): 1,885 paths with status and section(s).
- [Unverified items, all sections](fork-bible/unverified-all.md).

### Coverage proof (reproducible)

Commit list commands (pinned `upstream/main` = `e8593440b9c`; merge base `e3dcf67900e`):

```
git log --no-merges --format=%h main ^upstream/main | wc -l      # 413
git log --merges    --format=%h main ^upstream/main | wc -l      # 35
git diff --name-status -M upstream/main...main | wc -l           # 1885
```

Checks run (script reproduced below; every loop printed nothing, meaning no gaps):

```
# each non-merge SHA present in Appendix A         -> 0 missing of 413
git log --no-merges --format=%h main ^upstream/main | while read h; do grep -q "`$h" docs/fork-bible/appendix-a-commits.md || echo MISSING $h; done
# each merge SHA present in Appendix A              -> 0 missing of 35
git log --merges --format=%h main ^upstream/main | while read h; do grep -q "`$h" docs/fork-bible/appendix-a-commits.md || echo MISSING $h; done
# each changed path present in Appendix B           -> 0 missing of 1885
git diff --name-status -M upstream/main...main | awk -F'\t' '{print $NF}' | while IFS= read -r p; do grep -qF "`$p`" docs/fork-bible/appendix-b-files.md || echo MISSING "$p"; done
# each non-merge SHA cited in at least one section file 01-17 -> 0 uncited of 413
cat docs/fork-bible/[0-9][0-9]-*.md > /tmp/all.txt; git log --no-merges --format=%h main ^upstream/main | while read h; do grep -q "$h" /tmp/all.txt || echo UNCITED $h; done
```

Result: 413 of 413 non-merge commits, 35 of 35 merges, 1,885 of 1,885 paths covered. Each area writer also confirmed with a script that every SHA of its list appears in its file (see each file's `## Coverage`). Five paths changed only by merge resolutions (no non-merge commit touches them) are assigned to 17, which explains them: `src/main/bots/bot-mail-chat.performance.test.ts`, `src/main/startup/main-process-ready.ts`, the two `native-chat/usage` files, `src/shared/bots/bot-sidebar-tree.test.ts`.

## 8. Unverified (whole bible)

Per-section lists are in [unverified-all.md](fork-bible/unverified-all.md). Gaps that affect replay:

- Nothing was executed: no test, typecheck, build or replay was run to confirm the bible reproduces the product. Statements about tests come from file names, commit stats and reading the code.
- Design documents the code cites as "Plan x.y" / "Decision n" are not in the repo (in `docs/` or elsewhere I could reach); "Why" entries rest on commit messages, code comments and PRs #1-#20, and say "Reason not recorded" where nothing exists. PR numbers were looked up only for merges (section 17).
- The 54-bug audit has no recorded list; [11](fork-bible/11-audit-and-security-fixes.md) derives 59 rows from the diff, and they cannot be matched one-to-one to the audit's 54 items.
- Mascot source art and the FAS-03 picture are binary assets with no recorded source; image sizes come from commit messages.
- Mobile work was tested only on an Android emulator per the PRs; no real iPhone, Duo or tablet test is recorded.
- It is not recorded whether `agent.send`/`agent.wait` being ungated by `assertForkReadsChat` after the `6ff8c322748` merge was intended.
- Tracker titles not found: the advisory slop-killer CI check (`slop_scan.py --changed`, `slop_ast.py --changed`), a commit named for the Windows Codex config warning (the branch is merged, no commit names it), and "stuck tool-less bot chats" (only the inline-approval part exists, on the 114 branches).
- Uncommitted work in three other worktrees was counted, not read.
- The sync ledger on `sync/upstream-20261213` (about 98k lines) was read only at its head.
- Several area files note individual functions, constants or test bodies they did not read in full.
