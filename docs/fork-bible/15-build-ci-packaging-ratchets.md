# 15: Build, packaging, CI, dependency overrides, branding, ratchets

This area holds the fork's changes that are not product features. They fall into these groups:

- dependency and security overrides: ws, tar, cross-spawn, and a node-gyp patch
- perf benchmarks and a startup budget (P1, P3, P4)
- a watcher parity diagnostic (R1d)
- test-determinism fixes for tests that failed on the fork's CI or on Windows (mostly upstream tests; four of the files are fork-created, see Feature 4)
- the "Orca Pixel" artwork and the blue icon background
- the mobile TestFlight/EAS profile
- mobile web bundle budget ratchets
- a Gitleaks ignore file

A closing table lists every file under `config/` the fork changed (ratchet baselines, build, localization and mobile-web scripts, patches), with the commit for each.

There is also a section on Orca Blue identity, which answers what is actually different from stock. Short answer: only the artwork and the mobile TestFlight bundle id. The desktop app name, appId, data directory, update feed and signing are all unchanged from upstream.

---

## Orca Blue identity vs stock

Compared against `git show e3dcf67900e:<path>` for `config/electron-builder.config.cjs`, `package.json`, `resources/`, `mobile/app.json` and `src/main/persistence/loading-store/user-data-path.ts`.

| Aspect                                           | Fork (`main`)                                                                                                                                                                                             | Stock                     | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Desktop `appId`                                  | `com.stablyai.orca` (`electron-builder.config.cjs`)                                                                                                                                                       | same                      | **UNCHANGED**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `productName`                                    | `'Orca'`                                                                                                                                                                                                  | same                      | **UNCHANGED**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `package.json` `name`, `homepage`                | `orca`, `https://github.com/stablyai/orca`                                                                                                                                                                | same                      | **UNCHANGED** (`version` follows upstream merges)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| URL protocol                                     | `orca://`                                                                                                                                                                                                 | same                      | **UNCHANGED**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Data dir / userData                              | `user-data-path.ts` has no diff since `e3dcf67900e`                                                                                                                                                       | same                      | **UNCHANGED**: fork and stock share the same profile folders. Fork data lives in an extra `orca-fork.json` per profile (area 01, F03).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Update channel / feed                            | Builder config's dev-channel repos (`orca-hourly`, `orca-adhoc`) and release info have no diff. `src/main/updater` changes are only ShipIt leftover recovery and its test (another area)                  | same                      | **UNCHANGED**: a packaged fork build would check stock's feed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Signing                                          | Mac team `ORCA_MAC_TEAM_ID` and SignPath Windows signing (`publisherName: 'SignPath Foundation'`) have no diff                                                                                            | same                      | **UNCHANGED**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Side-by-side install with stock                  | Same appId, productName and userData                                                                                                                                                                      |                           | **Not supported for default packaged desktop installs**: the two would collide on install and profile. Dev builds are isolated (`configure-process.ts:225-232` sets userData to `ORCA_DEV_USER_DATA_PATH` or `orca-dev`), and a launch with Electron's `--user-data-dir` also gets its own profile. The iOS TestFlight app `com.loadxf.orca.mobile` installs beside stock `com.stably.orca.mobile`; only the `orca://` scheme overlaps. Desktop auto-update still points at stock's feed (`electron-builder.config.cjs` `publish` = GitHub `stablyai/orca`; `updater-setup.ts:218-219` feed `https://github.com/stablyai/orca/releases/latest/download`), so an installed fork build will offer to update to stock Orca. On Android the fork keeps stock's package `dev.orca.app`, so the fork app replaces stock rather than sitting beside it. |
| Builder config diff                              | Only adds `botSlackIconArtResource` (`resources/bot-slack-icons` to `bot-slack-icons`) to `commonExtraResources` and `'!resources/bot-slack-icons/**'` to `files`                                         |                           | Bots area, not identity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Desktop icons                                    | Orca Pixel artwork, blue `#0d62ff` background (see the next section)                                                                                                                                      | Stock whale on gray/black | **CHANGED**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| App icon choices                                 | `APP_ICON_OPTIONS` is still `classic`, `watercolor`, `blue`; default `classic`                                                                                                                            | same ids                  | Ids unchanged, artwork redrawn. "Blue Orca" is an upstream option, not a fork addition.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Mobile app name, slug, scheme, Android `package` | `Orca`, `orca-mobile`, `orca`, `dev.orca.app`                                                                                                                                                             | same                      | **UNCHANGED**: because the Android package `dev.orca.app` (`mobile/app.json`) is stock's, a fork Android build replaces stock Orca on a phone and cannot be installed beside it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Mobile iOS bundle id                             | `app.json` keeps `com.stably.orca.mobile`. The EAS `testflight` profile builds `com.loadxf.orca.mobile` through `ORCA_IOS_BUNDLE_IDENTIFIER`                                                              |                           | **CHANGED, TestFlight builds only**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Mobile Expo owner/project                        | `app.json` adds `"owner": "loadxf"` and `extra.eas.projectId`                                                                                                                                             | absent                    | **CHANGED**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Cloud services                                   | `https://relay.onorca.dev` and `https://login.onorca.dev` (`profile-cloud-auth-config.ts`), `https://push.onorca.dev` (`push-gateway-origin.ts`), `https://share.onorca.dev` (`artifact-cloud-config.ts`) | same                      | **UNCHANGED**: the fork talks to stock's cloud hosts, so fork changes under `cloud/apps/relay*` (area 11) are not live for fork users unless the fork hosts its own relay.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| CI workflows (`.github/`)                        | No diff since `e3dcf67900e`                                                                                                                                                                               | same                      | **UNCHANGED**, but a new `.gitleaksignore` file is read by Cloud Verify's Gitleaks step                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

The name "Orca Blue" is not in any build config. Packaged, the fork is "Orca".

---

## Feature 1: Dependency and security overrides

**What**: The fork moves to patched dependency versions for these advisories:

| Advisory            | Package     | Fix                                     |
| ------------------- | ----------- | --------------------------------------- |
| GHSA-37g9-w4hg-h9qr | ws          | 8.23.1 (7.5.14 for react-native's ws 7) |
| GHSA-ghv9-86vm-4v8m | cross-spawn | 7.1.2                                   |
| tar 7.x advisories  | tar         | 8.0.2                                   |

It also patches node-gyp so that it works with tar 8 and with pnpm store paths that contain `=`.

**Why**:

- **ws, cloud**: miniflare pins ws@8.21.0 and the relay resolved 8.22.2, which failed Cloud Verify's `pnpm audit`. This is the cloud-only part of upstream `3bc95e9d4f5` (stablyai/orca#54377).
- **ws and cross-spawn elsewhere**: ws-only and cross-spawn-only ports for the desktop, mobile and docs-site lockfiles.
- **tar 8**: from `d4eed927cd6`, "tar 7.5.24 carries 18 high advisories that are fixed only in tar 8, and no node-gyp or app-builder-lib release accepts tar 8 yet."
- **node-gyp Makefile patch**: Reason not recorded beyond the subject. The patch comment says the change keeps `=` in patched pnpm store paths from being parsed as a target-specific variable.

**How**:

- `cloud/pnpm-workspace.yaml` adds `overrides: 'ws@>=8 <8.23.0': ^8.23.1`. `cloud/pnpm-lock.yaml` is regenerated.
- Root `package.json`: `ws ^8.22.0` becomes `^8.23.1`. The devDependency `tar 7.5.22` becomes `8.0.2`.
- `pnpm-workspace.yaml` `patchedDependencies`: `ws@8.22.0` becomes `ws@8.23.1`. The patch file is renamed to `config/patches/ws@8.23.1.patch`; its content and hash are unchanged.
- `mobile/package.json`: ws becomes `^8.23.1`. `mobile/pnpm-lock.yaml` and `docs/site/pnpm-lock.yaml` are re-resolved.
- cross-spawn is re-resolved within existing ranges in the root, mobile, docs-site and `config/audit-tools/pnpm-lock.yaml`.
- tar 8 has no sync mode, so `config/scripts/orcad-distribution/server-artifact/pack-orcad-server-artifact.mjs` now awaits its single `tar.create` call.
- `docs/site/pnpm-workspace.yaml`: `'@vercel/container>tar': 7.5.22` becomes `'tar@>=7.0.0 <8.0.0': 8.0.2`.
- `pnpm-workspace.yaml` overrides `'node-gyp>tar': 8.0.2` and `'app-builder-lib>tar': 8.0.2`, and adds `node-gyp@12.4.0: config/patches/node-gyp@12.4.0.patch`. The patch makes two changes:
  1. In `lib/install.js`, header extraction uses `tar.extract({ input: source.iterator({ destroyOnReturn: false }), ... })` and then drains `source`. The pattern follows nodejs/node-gyp#3396.
  2. In `gyp/pylib/gyp/generator/make.py` `WriteAutoRegenerationRule`, dependencies go through `deps_regen_makefile :=`. This was added by `5d7816d203e`.

**Tests**: `pnpm install` and `pnpm audit`, run in the root, `cloud/` and `docs/site/`. Native rebuilds exercise the node-gyp patch (for example `pnpm test`, which runs `ensure-native-runtime`).

Per-commit notes:

- `670de24c092`: moves ws to 8.23.1 in the root, mobile and docs-site manifests and lockfiles (7.5.14 for react-native's ws 7) and renames the ws patch file.

**Commits**:

- `eac0bec3c42` and `cf4ad569a9c`: cloud ws. The second is a cherry-pick of the first onto another branch, with identical content.
- `670de24c092`: ws everywhere else.
- `9c7e79ed1dd`: cross-spawn, and tar moved only for the direct dependency.
- `d4eed927cd6`: supersedes the "node-gyp and app-builder-lib keep tar 7.x" part of `9c7e79ed1dd` with the scoped tar 8 overrides and the node-gyp patch.
- `5d7816d203e`: extends the node-gyp patch with the Makefile fix.

**Removals / upstream behaviour altered**:

- Upstream later added and then reverted a root-wide tar 8 override (`08d20624f0c`, per the `9c7e79ed1dd` message). The fork overrides only the two parents.
- The docs-site override is broadened from `@vercel/container>tar` to all tar 7 versions.

**Gotchas**:

- `pnpm-workspace.yaml` and the lockfiles conflict on almost every upstream sync. Re-resolve them; do not hand-merge.
- Drop the node-gyp patch and override when a node-gyp 12.x release requires tar 8. Drop the app-builder-lib override when electron-builder requires tar 8 (electron-userland/electron-builder#10683).
- The ws patch file name must match the version.

---

## Feature 2: Perf benchmarks and startup budget [P1, P3, P4]

**What**:

- `pnpm bench:terminal` reports MB/s for bare `@xterm/headless` against the main process's `HeadlessEmulator`, on the pipeline bench fixtures fed in 16 KiB chunks.
- `pnpm bench:startup:budget` runs the startup bench (3 launches, waiting for hydration) and fails when any phase median is over its limit, a budgeted milestone is missing, or a launch never hydrates. `--results <file>` re-checks an earlier run.
- The computer-use sidecar now exits after 5 idle minutes.

**Why**:

- **Terminal bench**: "It gives P2 and R2 a number to beat."
- **Budget limits**: "about 4-10x a Windows run, to catch regressions, not noise."
- **Bench fix**: on Windows, once a launch has created the isolated home's `AppData\Local`, every later launch on that fixture exits early.
- **Sidecar**: it held about 24 MB private memory for the life of the app. 5 minutes is longer than the 2-minute expiry of the state it keeps.

**How**:

- New `tests/tools/benchmarks/terminal-main-parse-bench.mjs`, plus the `bench:terminal` script in `package.json`.
- New `tests/tools/benchmarks/startup-budget-check.mjs` and `startup-budget.json`. The JSON maps phase names (`spawnToAppReady`, `totalToWorkspaceReady`, ...) to `{ maxMs, optional? }`. Add the script `bench:startup:budget`: `pnpm run ensure:electron-runtime && node tests/tools/benchmarks/startup-budget-check.mjs`.
- `tests/tools/benchmarks/startup-time-bench.mjs` deletes the fixture's `AppData\Local` before each launch.
- New `src/main/computer/sidecar-transport/fork-computer-sidecar-idle-exit.ts` exports `COMPUTER_SIDECAR_IDLE_EXIT_MS = 5 * 60_000` and `keepComputerSidecarWhileBusy(sidecar, promise)`. It keeps an in-flight count in a `WeakMap`, and the timer calls `shutdown()` only when the count is 0. The hook is in `sidecar-client.ts`, class `ComputerSidecarProcess`: `return result` becomes `return keepComputerSidecarWhileBusy(this, result)`.

**Tests**: Run the benches by hand. The idle exit has no unit test.

Per-commit notes:

- `33b72a33f81`: adds `terminal-main-parse-bench.mjs` and the `bench:terminal` script comparing bare `@xterm/headless` against `HeadlessEmulator` throughput in MB/s.
- `2791223501b`: adds `startup-budget-check.mjs`, `startup-budget.json` and the `bench:startup:budget` script that fails when a startup phase median exceeds its limit.
- `062c03e2913`: makes `startup-time-bench.mjs` delete the fixture home's `AppData\Local` before each launch so later Windows launches do not exit early.
- `460f3e711eb`: adds `fork-computer-sidecar-idle-exit.ts` and hooks `ComputerSidecarProcess` so the computer-use sidecar shuts down after five idle minutes.

**Commits**:

- `33b72a33f81` (P1)
- `2791223501b` (P3)
- `062c03e2913` (P3 bench fix)
- `460f3e711eb` (P4)

**Removals / upstream behaviour altered**: The computer-use sidecar no longer lives for the whole app session.

**Gotchas**:

- The budget is not wired into CI.
- `sidecar-client.ts` is an upstream file, so the one-line hook must be re-applied after upstream changes it.

---

## Feature 3: Watcher parity diagnostic [R1d]

**What**: `config/scripts/diagnostics/runtime-watchers/watcher-backend-parity.mjs` runs one scenario of file operations through both the Node watcher child and the Rust `orca-sidecar`. Both go through Orca's watcher protocol with production ignore options, and the script prints the events side by side. It fails only when Rust has no event for a path Node reports.

**Why**: The commit message records only what the script does and its Windows result: no missing paths; six steps differ only in event kind (Node adds an update after a create; Rust says create where Node says update on `.git` files) or in Rust also reporting a moved-in folder's contents. Why the comparison was wanted: Reason not recorded.

**How**: The diagnostic is a single script with no `package.json` entry. Its scenario covers create, change, delete, folders, temp-file saves, ignored folders, a folder moved in and a shallow `.git` watch. Kind differences and extra Rust events are listed but pass. Run it with `node config/scripts/diagnostics/runtime-watchers/watcher-backend-parity.mjs`.

**Tests**: The script is itself the test.

Per-commit notes:

- `8ebffc7924f`: adds `watcher-backend-parity.mjs`, which runs one file-operation scenario through the Node and Rust watchers and fails on paths Rust misses.

**Commits**: `8ebffc7924f`

**Removals / upstream behaviour altered**: None.

**Gotchas**: It needs a built Rust sidecar.

---

## Feature 4: Test-gate determinism and CI fixes

**What**: These fix tests that were flaky or broken on the fork's CI, Windows or GitHub runners, plus one Gitleaks history allowance. Most are upstream tests, but four are fork-created and exist in neither the merged upstream base `e3dcf67900e` nor `upstream/main` (checked with `git log --diff-filter=A` and `git cat-file -e`): `src/main/filesystem/merged-directory-link.test.ts`, `src/main/orca-profiles/cloud-auth/loopback-callback.test.ts` and `src/main/updater/mac-install/shipit-leftover-recovery.test.ts` were added by the audit commit `408e92013ad`, and `src/main/fork-assistant/assistant-review-excerpts.test.ts` by `dde72f006e1` (A42). Ordering consequence: `48a1eb4eaf3` cannot be applied before `408e92013ad`, and `09be95310ec` cannot be applied before `dde72f006e1`, because the files they edit do not exist yet.

**Why / How** (one row per commit):

| Commit                       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Reason (from message)                                                                                                                                                                                                                                                      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e91b44af5a9`                | `tests/e2e/workspaces/sidebar/card-title-rename.spec.ts` reads the seed repo's real branch                                                                                                                                                                                                                                                                                                                                                                                             | Ubuntu runners default `init.defaultBranch` to `master`, so the scheduled E2E run timed out                                                                                                                                                                                |
| `a04bcf68dc2`                | `tests/e2e/golden-journeys/golden-fresh-profile-terminal.spec.ts` scopes Skip to the "Skip onboarding?" dialog                                                                                                                                                                                                                                                                                                                                                                         | Upstream #53875's Bots card "Skip" matched first                                                                                                                                                                                                                           |
| `550dbf3e030`, `219ff15845c` | `agent-terminal-presence.test.ts` uses a fixed status timestamp                                                                                                                                                                                                                                                                                                                                                                                                                        | Clears the test-no-wall-clock finding inherited from upstream #53451. `219ff15845c` is a cherry-pick of `550dbf3e030`                                                                                                                                                      |
| `acfb76e83fc`                | `mobile/rpc-foundation/goldens/browser-pointer-click-fallback.json` re-keyed with the canonical golden writer                                                                                                                                                                                                                                                                                                                                                                          | Upstream #48757 hand-edited values without re-hashing                                                                                                                                                                                                                      |
| `c8b8b48bf7c`                | Product code: `src/renderer/src/components/native-chat/tools/tasks/dock/WorkerDockFailureStrip.tsx`, in the `useLayoutEffect` that claims focus on mount, now clears `continues.current` only when `continues.current !== failure.attempt` (was: always). See the paragraph below the table                                                                                                                                                                                            | Intermittent StrictMode failure in `NativeChatStructuredSessionStatus.stop-check.test.tsx` (cherry-pick of `04d33229d13`, a dangling commit on no branch: `git branch -a --contains 04d33229d13` prints nothing, so it can be garbage-collected and must not be relied on) |
| `09be95310ec`                | `assistant-review-excerpts.test.ts` helper type allows a `reasoning` role                                                                                                                                                                                                                                                                                                                                                                                                              | Vitest passed it but typecheck refused it                                                                                                                                                                                                                                  |
| `48a1eb4eaf3`                | `src/main/filesystem/merged-directory-link.test.ts` loads the real `node:fs/promises` once in `beforeAll` instead of in each `afterEach`/test; `loopback-callback.test.ts` replaces a sleep-loop port check with `expect.poll` and waits for the server's own response via `node:diagnostics_channel`; `shipit-leftover-recovery.test.ts` races two `prepareShipItStaging` runs through a `raceTwoProcesses` helper that holds each critical section until the rival enters or settles | Subject only: "make pre-sync test gates deterministic". Which runs failed: Reason not recorded                                                                                                                                                                             |
| `50ddd4a950e`                | New `.gitleaksignore` with two fingerprints `408e92013ad...:cloud/apps/relay/src/...test.ts:generic-api-key:<line>`                                                                                                                                                                                                                                                                                                                                                                    | Relay test fixtures were verified as not secrets. Cloud Verify (`.github/workflows/cloud-verify.yml`) runs Gitleaks over the full history                                                                                                                                  |

Per-commit notes:

- `e91b44af5a9`: makes `card-title-rename.spec.ts` rename the active card by the seed repo's real branch instead of a hardcoded `main`, fixing Ubuntu runners.
- `a04bcf68dc2`: scopes the Skip click in `golden-fresh-profile-terminal.spec.ts` to the Skip onboarding confirmation dialog rather than the Bots card's Skip button.
- `550dbf3e030`: replaces the wall-clock status timestamp in `agent-terminal-presence.test.ts` with a fixed value to clear the test-no-wall-clock finding.
- `219ff15845c`: is a cherry-pick of `550dbf3e030` onto another branch with the same fixed status timestamp change in `agent-terminal-presence.test.ts`.
- `09be95310ec`: widens the helper type in fork-created `assistant-review-excerpts.test.ts` so it can build a `reasoning` row that typecheck previously refused.
- `48a1eb4eaf3`: makes the three fork-created audit tests deterministic: one-time real fs loading, `expect.poll` with diagnostics-channel waits, and a two-process race helper.

`c8b8b48bf7c` in detail: the worker dock's failure line keeps a ref `continues` naming the attempt whose Retry was pressed, so the retried attempt's next failure line can reclaim focus. Under React StrictMode the mount layout effect is replayed; when that replay flushed after the line's own Retry was pressed, the unconditional reset dropped the continuation and focus was parked with no attempt. The guard keeps the continuation when it already names this line's attempt and still resets when the line takes another attempt's failure, the only non-replay case where the effect re-runs. Replay it against upstream's `WorkerDockFailureStrip.tsx` (an upstream file); it is a one-line guard and has no fork dependency.

**Tests**: Most of these commits change test files only. Three do not: `c8b8b48bf7c` changes product code (`WorkerDockFailureStrip.tsx`; covered by `NativeChatStructuredSessionStatus.stop-check.test.tsx`), `50ddd4a950e` adds the repo config file `.gitleaksignore` (exercised by Cloud Verify's Gitleaks step), and `acfb76e83fc` rewrites a recorded golden data fixture (`mobile/rpc-foundation/goldens/browser-pointer-click-fallback.json`; read by the strict golden reader in the mobile RPC foundation tests). Run the named specs.

**Removals / upstream behaviour altered**: `c8b8b48bf7c` changes when upstream's `WorkerDockFailureStrip` resets its Retry continuation (see above). The others change no product behaviour.

**Gotchas**: Keep `.gitleaksignore` entries exact (commit, path, rule, line). They are not secrets.

---

## Feature 5: Orca Pixel artwork and blue icon background

**What**:

- Every Orca mark uses the "Orca Pixel" pixel-whale artwork: desktop installer and runtime icons, the dev icons, the macOS menu-bar templates, Icon Composer source, `resources/logo.svg`, the docs logo and favicon, the mobile launcher, adaptive, splash, notification and favicon images, and `OrcaLogo`.
- Icon backgrounds are blue `#0d62ff`.
- Android 13 themed icons work through a monochrome image.
- The dev tray icon draws "DEV" to the left of the whale.
- Orca Web gets a favicon.

**Why**:

- From the commit messages: swap in "the supplied Orca Pixel assets". The 16 px optical mark is used on 14-16 px surfaces.
- The dev tray: the new whale fills the 22pt menu-bar template, so the badge can no longer be stamped over empty glyph space.
- Blue backgrounds: Reason not recorded beyond the subject.

**How**:

- **Binary assets replaced**:
  - `resources/build/icon.{icns,ico,png}`, `resources/icon.png`, `resources/icon-dev.png`, `resources/icon-dev-mac.png`
  - `resources/tray/orca-menu-barTemplate{,@2x}.png`
  - `resources/app-icons/orca-blue.png`, `orca-watercolor.png`, `orca-watercolor-mac.png`
  - `src/renderer/src/assets/app-icons/orca-{blue,watercolor}-preview.webp`
  - `docs/site/public/docs/favicon.ico`
  - `mobile/assets/{icon,adaptive-icon,splash-icon,notification-icon,favicon}.png`
  - new `mobile/assets/adaptive-icon-monochrome.png`
- **SVG**:
  - `resources/logo.svg` and `resources/icon-source/icon.icon/Assets/logo.svg` are redrawn.
  - New `resources/logo-16.svg` and `src/renderer/src/assets/orca-web-favicon.svg`.
  - `docs/site/public/docs/logo.svg`.
- **Icon Composer**: in `resources/icon-source/icon.icon/icon.json`, `fill` changes from `automatic-gradient` gray to `solid` `extended-srgb:0.05098,0.38431,1.00000,1.00000`, and the logo scale from 3 to 2.05.
- **Code**:
  - New `src/renderer/src/components/icons/OrcaPixelMarkIcon.tsx`: an inline 22x16 path using `currentColor`. `share-card-utils.tsx` and `mobile/slides/HomeSlide.tsx` use it.
  - Small mark swaps in `TitlebarLeftControls.tsx`, `orca-logo-settings-icon.tsx`, `HelpMenuItems.tsx`, `mobile-page.css`, and docs `DocsHeader.tsx` and `DocsFooter.tsx`.
  - `mobile/src/components/icons/OrcaLogo.tsx` is redrawn.
  - `src/shared/app-lifecycle/identity/app-icon.ts` adds `export const ORCA_ICON_BACKGROUND = '#0d62ff'`. It is used by `onboarding/landing/landing-layout.tsx` and `mobile/src/onboarding/NotificationOnboardingPreview.tsx`.
  - `docs/site/src/lib/docs-og-image.tsx` uses blue.
  - `mobile/app.json`: splash, `adaptiveIcon` and the expo-splash-screen `backgroundColor` change from `#111111` to `#0d62ff`, and `adaptiveIcon.monochromeImage` is added.
  - `src/main/tray/tray-dev-badge.ts` `stampTrayDevBadge` allocates a wider bitmap (`width + BADGE_SPAN`), copies the glyph to the right, and centres DEV vertically. There is a one-line change in `src/main/tray/mac-menu-bar-image.ts`.
  - `src/renderer/web-index.html` adds `<link rel="icon" type="image/svg+xml" href="/src/assets/orca-web-favicon.svg" />`. The mobile WebView shell keeps `href="data:,"`.

**Tests**: Check visually. Tray badge tests, if any, live beside `tray-dev-badge.ts` (not checked).

Per-commit notes:

- `66f0452219c`: replaces the mobile launcher, adaptive, splash, notification and favicon images and the `OrcaLogo` component with Orca Pixel artwork.
- `494c6fc2e24`: replaces desktop installer, runtime, dev and menu-bar icons, `resources/logo.svg` and the docs logo and favicon with Orca Pixel artwork.
- `476af321a80`: widens the dev tray bitmap in `stampTrayDevBadge` so DEV sits left of the whale, and adds the Orca Web SVG favicon.

**Commits**:

- `66f0452219c`: mobile.
- `494c6fc2e24`: desktop and docs.
- `476af321a80`: dev tray and web favicon.
- `8d2363b8725`: blue backgrounds; re-exports the icons and favicons from the first two.

**Removals / upstream behaviour altered**: Stock artwork is removed everywhere. The gray Icon Composer gradient is replaced with solid blue.

**Gotchas**:

- Replay `8d2363b8725` last. It overwrites binaries from `66f0452219c` and `494c6fc2e24`.
- Upstream icon changes conflict as binaries; always take ours.

---

## Feature 6: Mobile TestFlight / EAS build

**What**: `eas build --profile testflight` builds the iOS app as `com.loadxf.orca.mobile` under the `loadxf` Expo project, with production APNs. `eas submit --profile testflight` submits it to a fixed App Store Connect app. The App Store update check looks up the bundle id the app was built with.

**Why**: From the commit message: build the fork under its own bundle id. `eas submit --non-interactive` refuses without `ascAppId`.

**How**:

- New `mobile/eas.json`:
  - `cli.appVersionSource: "remote"`
  - `build.testflight`: `distribution: store`, `ios.autoIncrement: buildNumber`, and env `ORCA_IOS_APS_ENVIRONMENT=production` and `ORCA_IOS_BUNDLE_IDENTIFIER=com.loadxf.orca.mobile`
  - `submit.testflight.ios.ascAppId`, a public App Store id
- `mobile/app.config.js`: `ios.bundleIdentifier: process.env.ORCA_IOS_BUNDLE_IDENTIFIER ?? config.ios?.bundleIdentifier`.
- `mobile/app.json`: `owner: "loadxf"` and `extra.eas.projectId`.
- `mobile/src/app-update/app-store-update-source.ts` and `app-update-runtime.ts` use the built bundle id.
- `mobile/README.md` documents the profile.
- Expo and Apple credentials live in the EAS account, not in the repo.

**Tests**: Run `eas build --profile testflight --platform ios` (needs the Expo account).

Per-commit notes:

- `6c67a100a41`: adds `mobile/eas.json` with the `testflight` profile and lets `ORCA_IOS_BUNDLE_IDENTIFIER` override the iOS bundle id in `app.config.js`.
- `20e40545ec0`: adds `submit.testflight.ios.ascAppId` to `mobile/eas.json` so non-interactive `eas submit` targets a fixed App Store Connect app.

**Commits**:

- `6c67a100a41`
- `20e40545ec0`: adds `ascAppId`.

**Removals / upstream behaviour altered**: Stock builds still use `com.stably.orca.mobile`, because the env override is unset.

**Gotchas**: Without `ORCA_IOS_BUNDLE_IDENTIFIER`, a local build is stock's bundle id.

---

## Feature 7: Mobile native build fixes

**What and how**:

- `600b9672a4c` adds `mobile/patches/react-native-libsodium@1.7.0.patch`, which normalizes `NODE_MODULES_DIR` backslashes for CMake and Gradle on Windows Android builds. It is registered in `mobile/pnpm-lock.yaml`.
- `02ca82f5860`: `mobile/src/theme/mobile-theme.ts` no longer imports react-native. It reads the colour scheme lazily from `matchMedia`, because the postinstall terminal-document bundle (esbuild) cannot parse react-native's Flow entry.
- `c28c7369522`: `mobile/packages/expo-two-way-audio/ios/AudioEngine.swift` rebuilds the audio engine after a media services reset. Reason not recorded beyond the subject.

**Tests**: An Android build on Windows, `cd mobile && pnpm install` (postinstall), and an iOS device test.

**Commits**: `600b9672a4c`, `02ca82f5860`, `c28c7369522`

**Removals / upstream behaviour altered**: None.

**Gotchas**: Re-check the libsodium patch when react-native-libsodium is upgraded.

---

## Feature 8: Mobile web bundle budgets (ratchets)

**What**: The phone web page's eager budget and shared-chunk merge limit were raised for the fork's phone features, with owner approval recorded in code comments.

**Why**:

- The fork's phone features grew the page.
- SectionHeader's fold-all inset pushed ListGroup's shared chunk past 18 KiB, which un-merged 20 chunks (108 scripts against a ceiling of 94).

**How**:

- `config/scripts/build/mobile-web-app/verify-mobile-web-app-bundle.mjs`: `MOBILE_WEB_APP_BUNDLE_MAX_EAGER_BYTES` goes from `12 MiB + 368 KiB` to `12 MiB + 420 KiB` in dated steps, each with a comment:
  - +19 KiB to 387 KiB
  - +6 KiB to 393 KiB
  - +15 KiB to 408 KiB
  - +12 KiB to 420 KiB

  The step to 420 is in a commit of another area (dated 2026-12-13). The on-demand check is renamed from `outfitSheetsOnDemand` to `mascotPicturesOnDemand` and reads `mobile/assets/bot-mascots/*.webp`. That rename belongs to the bots area.

- `mobile-web-app-chunk-grouping.mjs`: `MERGED_SHARED_CHUNK_MAX_BYTES` goes from `18 * 1024` to `19 * 1024`.
- Code fixes that keep the bundle down:
  - `mobile/src/components/list/ListGroup.tsx` renders both folding layouts from one tree.
  - `nav-bar-rail-page.tsx` recomputes the bar on the collector version (react-compiler hazard ratchet).
  - `page-bar-rail-icons.ts` imports `NavBarButton` as a type.
  - `8fe5c6341f7` reverted a ListGroup header-style growth and marks the Bots header with an icon instead.
- `64fc8962adc` also replaced literal curly quotes and ellipses with escapes in `suggested-reply-prompt.ts` and `assistant-own-settings-gate.ts`, because the orcad server bundle must be ASCII.
- Other route and grant changes in this folder (`headerRail`, the `pageBarRail` grant, `MOBILE_WEB_APP_WORKING_MOTION_STYLE`) come from other areas' commits.

**Tests**: `pnpm build:mobile-web` (build, then verify), `pnpm check:mobile-react-compiler-hazard-ratchet`, `pnpm audit:react-doctor`.

Per-commit notes:

- `943aa88e3a6`: raises the mobile web eager budget by 19 KiB, lifts the shared-chunk merge limit to 19 KiB, and fixes the PR lint gates.

**Commits**:

- `8fe5c6341f7`
- `943aa88e3a6`: +19 KiB, merge limit 19 KiB
- `64fc8962adc`: +6 KiB, ASCII escapes
- `8e03bc84d6f`: +15 KiB

  The NavBar collapse and BottomSearchBar keyboard parts of `8e03bc84d6f` are mobile UI and belong to the mobile area.

**Removals / upstream behaviour altered**: The upstream budget constants were raised.

**Gotchas**:

- These constants conflict whenever upstream bumps its own budget. Keep the higher value and the dated comment trail.
- Any new web-reachable phone feature needs a measured bump and owner approval.

---

## Config files the fork changed

From `git diff e3dcf67900e main --stat -- config/`. Commits are the fork commits since the fork point that touch each path (`git log e3dcf67900e..main -- <path>`); several belong to other areas.

| Path                                                                               | What changed                                                                                                                                                                                                                                                                                                                                                                                              | Commits                                                                                             |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `config/main-blocking-helper-baseline.txt`                                         | Ratchet counts lowered or re-pointed: entries removed for `server-opencode-binder.ts`, `opencode-acp-connection.ts`, `lazy-account-and-diagnostic-ipc-handlers.ts`; counts reduced for `diagnostics.ts` (22 to 5), `computer.ts` (15 to 7), `register-core-handlers.ts`, `cursor-auth.ts`, `opencode-go-api-key-source.ts`, `structured-agent-runtime-registrations.ts`, `foreign-sqlite-reader-spawn.ts` | `408e92013ad`, `0a46cc106ae`, `a592d9bf56b`                                                         |
| `config/main-blocking-sqlite-baseline.txt`                                         | `browser-cookie-firefox-import.ts` 5 to 1                                                                                                                                                                                                                                                                                                                                                                 | `408e92013ad`                                                                                       |
| `config/main-sync-fs-baseline.txt`                                                 | Counts reduced for `browser-client-download-relay.ts`, `browser-cookie-firefox-import.ts`, `atomic-file-publication.ts`; entries removed for `browser-client-upload-staging.ts`, `foreign-sqlite-reader-spawn.ts`, `ipc/diagnostics.ts`                                                                                                                                                                   | `9b159ad661e`, `408e92013ad`, `0a46cc106ae`                                                         |
| `config/audit-tools/pnpm-lock.yaml`                                                | cross-spawn re-resolved (Feature 1)                                                                                                                                                                                                                                                                                                                                                                       | `9c7e79ed1dd`                                                                                       |
| `config/electron-builder.config.cjs`                                               | `botSlackIconArtResource` extra resource and `files` exclusion (identity table above)                                                                                                                                                                                                                                                                                                                     | `31097d1ea13`                                                                                       |
| `config/patches/node-gyp@12.4.0.patch`                                             | New patch: tar 8 header extraction and Makefile `=` fix (Feature 1)                                                                                                                                                                                                                                                                                                                                       | `d4eed927cd6`, `5d7816d203e`                                                                        |
| `config/patches/ws@8.23.1.patch`                                                   | Renamed from `ws@8.22.0.patch`, content unchanged (Feature 1)                                                                                                                                                                                                                                                                                                                                             | `670de24c092`                                                                                       |
| `config/scripts/build/mobile-web-app/verify-mobile-web-app-bundle.mjs`             | Eager budget raised in dated steps; mascot on-demand check (Feature 8)                                                                                                                                                                                                                                                                                                                                    | `943aa88e3a6`, `64fc8962adc`, `8e03bc84d6f`, `d0f7aac79d9`, `9d48fef984f` (merged by `2b8a795787c`) |
| `config/scripts/build/mobile-web-app/mobile-web-app-chunk-grouping.mjs`            | `MERGED_SHARED_CHUNK_MAX_BYTES` 18 to 19 KiB (Feature 8)                                                                                                                                                                                                                                                                                                                                                  | `943aa88e3a6`                                                                                       |
| `config/scripts/build/mobile-web-app/mobile-web-app-page-styles.mjs`               | Adds `MOBILE_WEB_APP_WORKING_MOTION_STYLE` (CSS keyframes for working indicators)                                                                                                                                                                                                                                                                                                                         | `25e5bb76341`                                                                                       |
| `config/scripts/build/mobile-web-app/build-mobile-web-app-bundle.mjs`              | Injects `MOBILE_WEB_APP_WORKING_MOTION_STYLE` into the page `<head>`                                                                                                                                                                                                                                                                                                                                      | `25e5bb76341`                                                                                       |
| `config/scripts/build/mobile-web-app/mobile-web-page-routes.mjs`                   | Adds optional grant `headerRail` and the `pageBarRail` grant (`PAGE_BAR_RAIL_GRANT`) on every route, for the iPhone Duo side column                                                                                                                                                                                                                                                                       | `9313da986b7`, `b366be2ab3d`                                                                        |
| `config/scripts/diagnostics/runtime-watchers/watcher-backend-parity.mjs`           | New watcher parity diagnostic (Feature 3)                                                                                                                                                                                                                                                                                                                                                                 | `8ebffc7924f`                                                                                       |
| `config/scripts/git/fork-commit-ids/check-fork-commit-ids.mjs`                     | New fork commit-id check; later defaults to the upstream branch (area 01, F02 and F02a)                                                                                                                                                                                                                                                                                                                   | `8add302bbfe`, `679315f33d9`                                                                        |
| `config/scripts/locale-catalog/locale-ko-key-overrides.json`                       | Removes three Korean overrides for source-control integration card strings whose English changed                                                                                                                                                                                                                                                                                                          | `976f0d47c9d`                                                                                       |
| `config/scripts/localization/catalog-validation/fork-english-catalog.mjs`          | New: loads the fork-owned English catalog (area 01, F01)                                                                                                                                                                                                                                                                                                                                                  | `74a0a479f71`                                                                                       |
| `config/scripts/localization/catalog-validation/localization-surfaces.mjs`         | `forkEnglishCatalog: true` so fork English counts as part of `en.json`                                                                                                                                                                                                                                                                                                                                    | `74a0a479f71`, `6ff8c322748` (upstream merge)                                                       |
| `config/scripts/localization/catalog-validation/verify-localization-catalog.mjs`   | For surfaces with `forkEnglishCatalog`, checks keys against `en.json` merged with the fork catalog (`mergeForkEnglishCatalog`); missing fork keys (`isForkKey`) are added to the fork catalog file, not to `en.json` (area 01, F01)                                                                                                                                                                       | `74a0a479f71`                                                                                       |
| `config/scripts/localization/source-extraction/verify-localization-extraction.mjs` | Extraction check accepts keys from the fork catalog (area 01, F01)                                                                                                                                                                                                                                                                                                                                        | `74a0a479f71`                                                                                       |
| `config/scripts/orcad-distribution/server-artifact/pack-orcad-server-artifact.mjs` | Awaits `tar.create` for tar 8 (Feature 1)                                                                                                                                                                                                                                                                                                                                                                 | `9c7e79ed1dd`                                                                                       |
| `config/scripts/orcad-distribution/server-bundle/build-orcad.mjs`                  | Copies `resources/bot-slack-icons` into the orcad bundle                                                                                                                                                                                                                                                                                                                                                  | `31097d1ea13`                                                                                       |
| `config/scripts/workflow/source-routing/pr-package-test-paths.mjs`                 | Adds `resources/bot-slack-icons/` to the PR package-test path list                                                                                                                                                                                                                                                                                                                                        | `31097d1ea13`                                                                                       |

---

## Verify (replayer checklist)

```
pnpm install                                    # root; also in cloud/, docs/site/, mobile/
pnpm audit                                      # root, cloud/, docs/site/
pnpm typecheck && pnpm test
pnpm lint
pnpm build:mobile-web                           # bundle budget and chunk merge
pnpm check:mobile-react-compiler-hazard-ratchet
pnpm audit:react-doctor
pnpm bench:terminal
pnpm bench:startup:budget                       # needs the electron runtime
node config/scripts/diagnostics/runtime-watchers/watcher-backend-parity.mjs
cd mobile && pnpm test && pnpm typecheck
# E2E specs: tests/e2e/workspaces/sidebar/card-title-rename.spec.ts,
#            tests/e2e/golden-journeys/golden-fresh-profile-terminal.spec.ts
# Unit: agent-terminal-presence.test.ts, NativeChatStructuredSessionStatus.stop-check.test.tsx,
#       assistant-review-excerpts.test.ts, merged-directory-link.test.ts,
#       loopback-callback.test.ts, shipit-leftover-recovery.test.ts
# Mobile release: eas build --profile testflight --platform ios; eas submit --profile testflight
```

## Coverage

32 of 32 commits referenced (checked by script against the Appendix A rows for this section; each described in a prose clause per `check-prose-coverage.py`).

## Unverified

- PR numbers for these commits were not looked up.
- Whether `tray-dev-badge.ts` has a unit test was not checked.
- None of the listed verify commands were run.
- The reason for the blue background, the node-gyp Makefile fix, the iOS audio reset and the `48a1eb4eaf3` test changes is not recorded beyond the commit subjects.
- The config table's commit column comes from `git log e3dcf67900e..main -- <path>`; per-commit diffs of `408e92013ad`, `0a46cc106ae`, `a592d9bf56b` and `9b159ad661e` for the baseline files were not read one by one, only the net diff.
