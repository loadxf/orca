# 01: Fork foundation (fork catalog, commit-id check, fork store)

These three pieces come before every other fork feature. Fork UI copy goes in a separate English catalog (`fork-en.json`, `fork` namespace), so syncs of upstream `en.json` never conflict with it. A developer script checks that every fork commit subject ends with exactly one plan item id. A fork-owned JSON store (`orca-fork.json`) in each profile folder holds fork data that upstream's profile store would drop. The store follows upstream's project id changes and moves with a project when the project is transferred between profiles. Bots (B items) and the assistant (A items) persist through this store, so replay F03 before any of them. Upstream files touched: two i18n init files, four localization scripts, `package.json`, the startup ready sequence, the profile transfer IPC handler and desktop shutdown.

Replay order: F01, then F02, then F03 (store, then its fixes), then the quit/retry fixes.

---

## F01: Fork-owned English catalog

**What**: Fork UI strings resolve from `src/renderer/src/i18n/fork-en.json`, which holds one top-level key, `fork`. Code reads fork keys as `t('fork.bots.chats.agentsRunning')` and so on. Upstream locales are not translated for fork keys. Fork keys exist only in English and resolve from the English resources.

**Why**: From the commit message: "Fork copy lives under the `fork` namespace in fork-en.json so syncing upstream's en.json never conflicts with it." The catalog checks and extraction checks treat it as part of en.json, and `--fix` writes fork keys there.

**How**:

- New `src/renderer/src/i18n/fork-en.json` with the shape `{ "fork": { ... } }`. Any other top-level key is an error.
- `src/renderer/src/i18n/i18n.ts`: `import forkEnglish from './fork-en.json'`. `englishResources: enRuntimeRequired` becomes `englishResources: { ...enRuntimeRequired, ...forkEnglish }`. The merge is shallow, and that is safe because the fork file holds only `fork`.
- `src/main/i18n/main-i18n.ts`: `import forkEnglish from '../../renderer/src/i18n/fork-en.json'`. The `createOrcaI18n` argument changes from `englishResources: {}` to `englishResources: forkEnglish`. The code comment says plural forms need the fork copy as a resource.
- New `config/scripts/localization/catalog-validation/fork-english-catalog.mjs` exports these:
  - `FORK_ENGLISH_CATALOG_PATH`
  - `FORK_KEY_NAMESPACE = 'fork'`
  - `isForkKey(key)`
  - `readForkEnglishCatalog(root)`, which throws on any top-level key other than `fork`
  - `mergeForkEnglishCatalog(en, fork)`, which throws if `en.json` holds `fork`
- `localization-surfaces.mjs`: the desktop surface gets `forkEnglishCatalog: true`.
- `verify-localization-catalog.mjs` `main()`:
  - The key set becomes `englishKeys()` over the merged catalog.
  - Under `--fix`, missing keys that pass `isForkKey` go into `fork-en.json`, which is written back. All other missing keys go into `en.json`.
- `source-extraction/verify-localization-extraction.mjs`: compares extraction against `mergeForkEnglishCatalog(upstreamEnglishCatalog, forkEnglishCatalog)`.

**Tests**: `pnpm verify:localization-catalog`, `pnpm verify:localization-extraction` and `pnpm verify:localization-coverage` all exercise the merge. No unit test file was added.

**Commits**: `74a0a479f71`

Per-commit notes:

- `74a0a479f71`: adds `fork-en.json` and `fork-english-catalog.mjs`, merges the fork catalog into English resources in `i18n.ts` and `main-i18n.ts`, and makes the catalog and extraction checks read the merged catalog.

**Removals / upstream behaviour altered**: Main-process English resources were `{}` and are now the fork catalog. Upstream English copy is unchanged.

**Gotchas**:

- Never add `fork` to `en.json`. The merge throws if you do.
- Mobile has its own catalog (`mobile/src/i18n/locales/en.json`). F01 does not cover it, and fork mobile copy was added straight into the mobile `en.json` (for example in `5947defbca1`, area 09).
- `i18n.ts` and `main-i18n.ts` are small upstream files. Re-apply the one-line resource change after upstream rewrites them.

---

## F02: Fork commit-id check

**What**: `pnpm check:fork-commits` lists the non-merge commits from the merge base with upstream to `HEAD`. It fails (exit 1) on any commit whose message has no item id, has more than one, or does not end its subject with the id. It prints per-item counts. Bad arguments, or no upstream ref found, exit 2.

**Why**: From the commit message: every fork commit carries exactly one bracketed plan id at the end of its subject. The fix commit adds that a default of `main` checked zero commits when run on `main`. It also says the check "stays out of CI".

**How**:

- `config/scripts/git/fork-commit-ids/check-fork-commit-ids.mjs` exports `upstreamBase()`, `commitIdProblem(message)` and `main(argv)`.
- The id regex is `[A-Z][0-9]{1,2}[a-z]?` in brackets (for example `F01`, `B07a`, `R1d`).
- The base comes from the first of these that is set:
  1. `--base=<ref>`
  2. the `ORCA_FORK_BASE` env var
  3. `refs/remotes/upstream/{main,master}`
  4. any remote whose name or URL matches `stablyai/orca`
- With none found, it stops and tells you to add the `upstream` remote.
- `package.json` script: `"check:fork-commits": "node config/scripts/git/fork-commit-ids/check-fork-commit-ids.mjs"`.

**Tests**: None. To check it by hand, run `pnpm check:fork-commits` on a branch with an upstream remote.

**Commits**:

- `8add302bbfe`: adds `check-fork-commit-ids.mjs` and the `check:fork-commits` script in `package.json`; the first version compared against `main` (or `--base` / `ORCA_FORK_BASE`) by default.
- `679315f33d9` (area 15 list) changes the default to the upstream branch and adds `upstreamBase()`.

**Removals / upstream behaviour altered**: None.

**Gotchas**:

- Many commits on `main` have no id: upstream cherry-picks, and later fork commits such as `56b1ca6d6fd`, `5d7510473d9` and most area-15 commits. Run on `main`, the check fails. It is a convention aid, not a gate.

### F02a: The check defaults to the upstream branch, not `main` (`679315f33d9`)

**What**: With no `--base` and no `ORCA_FORK_BASE`, the check now compares `HEAD` with the upstream branch the fork follows instead of `main`. If no upstream ref can be found it prints how to add one and exits 2 instead of passing silently.

**Why**: From the commit message: "With `--base=main` as the default, running the check on `main` compared main with itself, checked zero commits and always passed." The message also records that the check "stays out of CI".

**How** (all in `config/scripts/git/fork-commit-ids/check-fork-commit-ids.mjs`):

- New private helpers `refExists(ref)` (`git rev-parse --verify --quiet <ref>^{commit}`, false on error) and `remoteUrl(remote)` (`git remote get-url`, empty string on error), and the constant `UPSTREAM_REPO = /stablyai\/orca(\.git)?$/i`.
- New export `upstreamBase()`: lists `git remote`, tries a remote named `upstream` first, then any remote whose name or URL matches `UPSTREAM_REPO`; for each it returns the first existing `refs/remotes/<remote>/main` or `.../master`, else `null`.
- `parseArgs(argv)`: the default base changes from `process.env.ORCA_FORK_BASE ?? 'main'` to `?? null`, then `options.base ??= upstreamBase()`. A still-null base throws an error naming the fix (`git remote add upstream https://github.com/stablyai/orca.git && git fetch upstream`, or `--base=<the upstream commit the fork follows>`). The unknown-option message now says "default: the upstream branch".
- `main(argv)`: wraps `parseArgs` in `try`/`catch`, prints the message to stderr and returns 2, so argument and missing-upstream errors are exit 2, distinct from the exit 1 for bad commit ids.

**Tests**: None. Check by hand: run `pnpm check:fork-commits` in a clone with and without an `upstream` remote.

**Commits**: `679315f33d9` (fixes `8add302bbfe`).

**Removals / upstream behaviour altered**: None upstream (the script is fork-only). The fork's own default `main` is removed.

**Gotchas**: A partial or stale `upstream` fetch moves the merge base and changes which commits are checked. On `main` it now reports real problems (see the F02 gotcha), which is the intended result.

---

## F03: Fork-owned data store per profile

**What**: Each Orca profile folder gets `orca-fork.json`, written atomically after each change. Fork features read and write typed records in it by `kind` and `key`. A record can belong to a project. When upstream changes a project's id (the repo to git to GitHub identity promotion), its records are re-keyed to follow. When a project is copied or moved to another profile, its records are copied too, and on a move they are removed from the source. This works even if the target profile is closed.

**Why**: From the commit message: the file "sits in the profile folder, so deleting the profile or Orca's data removes it and upstream builds never drop its fields." The fixes keep the stored project list small (it had held base64 icons), stop concurrent transfers from losing data, and let a project moved into a closed profile be found again.

**How**:

- `src/main/fork-store/fork-store.ts`
  - File path: `forkStoreFile(profileId, userDataPath)` is `getOrcaProfileDirectory(profileId)/orca-fork.json`.
  - Document shape, `FORK_STORE_VERSION = 1`:
    ```
    { version: 1,
      records: { [kind]: { [key]: { projectId: string|null, value: unknown, names?: string[] } } },
      projects: Project[]   // identity fields only: id, displayName, badgeColor:'', sourceRepoIds, createdAt, updatedAt
    }
    ```
    `parseDocument` rejects an unknown version or a malformed shape.
  - `class ForkStore`, with `static load(file)` and `static inMemory()`. A missing file, detected with `isDefinitiveAbsence`, gives an empty document.
  - Record methods:
    - `read` and `write(kind, key, value, projectId?, names?)`. `names` lists other projects the value refers to; it follows id changes and is read back with `readNames`.
    - `delete`, `prune(kind, keep)`, `list(kind)` (sorted by key) and `listForProject`.
  - Project methods:
    - `projectOfRepo(repoId)` and `noteProject(project)`.
    - `followProjects(currentProjects)` calls upstream's `carryProjectStateThroughIdentityChange` (from `src/shared/project/catalog/project-identity-succession`), then runs `rekeyProject(from, to)`. A record whose key equals the old project id is renamed to the new id.
  - Saving: `scheduleSave()` chains saves through `writePluginFileAtomically` (reused from `src/main/plugins/installation/plugin-atomic-file-write`). `flush()` resolves once the current save is on disk.
  - Process-level helpers:
    - `loadActiveForkStore(profileId)`. Load errors are kept and logged, and Orca still starts.
    - `getActiveForkStore()` throws the stored error, or `fork_store_not_loaded`.
    - `getActiveForkStoreFor(projects)` runs `followProjects` only when the signature of project ids and repo ids changes. Callers in `src/main/fork-bots/` include `bot-chat-projects.ts`, `fork-memory-fence.ts` and `fork-project-turn-context.ts`.
    - `flushActiveForkStore()`.
- `src/main/fork-store/fork-store-project-carry.ts`
  - `copyForkProjectRecords` and `removeForkProjectRecords`.
  - `carryForkProjectAfterTransfer({ userDataPath, activeProfileId, result })`:
    - Runs carries one at a time on a module-level `carrying` promise chain.
    - Logs failures and never throws.
    - Loads a closed profile's store from disk.
    - Calls `target.noteProject({ ...sourceProject, id: targetProjectId, sourceRepoIds: [targetRepoId] })`, then flushes the target.
    - Removes and flushes the source only when `result.mode === 'move'`.
- Hook points in upstream code:
  - Startup, `src/main/startup/main-process-ready.ts` `initializeMainProcessReady`. Right after `await initializeReadyFoundation()`, if `state.activeOrcaProfile?.profile.id` is set, it calls `await (await import('../fork-store/fork-store')).loadActiveForkStore(id)`. `a4e9ae62898` first put this in `main-process-ready-foundation.ts`. The upstream merge `6ff8c322748` moved it to this file, so replay the final location.
  - Profile transfer, `src/main/ipc/profiles/orca-profile-action-handlers.ts` `registerOrcaProfileActionHandlers`, in the project-transfer handler:
    - The relaunch (move) branch calls `await carryForkProjectAfterTransfer(...)` after the transfer and before `runBeforeProfileRelaunch`.
    - The non-relaunch branch is restructured so both sub-paths assign `result`, then run the carry, then `return result`.
  - Quit, `src/main/core-desktop/desktop-core-shutdown.ts` `beginDesktopCoreShutdown`. This was added by the later fixes; see the next section.

**Tests**: `src/main/fork-store/fork-store.test.ts` covers:

- record rules and re-keying
- identity-only projects
- two concurrent carries into one profile
- carrying on out of a closed profile

**Commits**:

- `a4e9ae62898`: the store, the carry, and both hooks.
- `a02c918957f`: adds `projectIdentity()`, so the store keeps only identity fields instead of whole project records with icons.
- `b0042f082ed`: serializes carries through the module-level `carrying` promise chain in `fork-store-project-carry.ts`, because two transfers into one closed profile each loaded and saved its whole store and overwrote the other's records; adds the concurrent-carry test.
- `368a3ea7453`: adds `noteProject` and uses it in the carry, so a project moved into a closed profile can be moved out again.

**Removals / upstream behaviour altered**: A profile transfer now does extra async work before it returns or relaunches. Upstream's transfer result is unchanged.

**Gotchas**:

- `orca-profile-action-handlers.ts` and `main-process-ready.ts` are upstream hot spots. Expect to re-place the hooks after each upstream sync.
- The store is per process. Switching profile relaunches Orca, so there is never a second active store.
- `followProjects` must run against current projects before each read, which is why callers use `getActiveForkStoreFor`. A plain `getActiveForkStore()` read can see stale project ids.

---

## Fork store: retry, quit flush and assistant record pruning

**What**: A failed save is logged and retried with backoff, from 5 s up to 5 min, at most 10 times. After that the next change tries again. Orca saves the store at quit even if the profile store's save failed. Assistant records that grow without limit are pruned once a night.

**Why**: From the commit messages: "A failed fork-store save was silent (an unhandled rejection, no retry) while the RPC had already answered ok, and nothing flushed it at quit." The second fix says the quit save was "skipped when [the profile save] rejected", and that failed saves were "retried every 5 seconds forever".

**How**:

- `fork-store.ts`:
  - Constants: `SAVE_RETRY_MS = 5_000`, `SAVE_RETRY_MAX_MS = 5 * 60_000` and `SAVE_RETRIES = 10`.
  - `scheduleSave` and `retryLater()`. The delay is `min(5s * 2^(n-1), 5min)`, and the timer is `unref`'d.
  - `flush()` cancels a pending retry and saves at once.
  - `flushActiveForkStore()` swallows errors and logs them.
- `desktop-core-shutdown.ts`: `{ name: 'fork-store', promise: storeFlush.catch(() => undefined).then(() => flushActiveForkStore()) }` is appended to the flush list after `state`.
- New `src/main/fork-assistant/assistant-record-pruning.ts`, `pruneAssistantRecords(store, automationIds, now, chatExists)`. It prunes these kinds:

  | Kind                            | Records dropped                                                      |
  | ------------------------------- | -------------------------------------------------------------------- |
  | `ROUTINES_DONE`                 | marks older than 7 days                                              |
  | `TOOL_PASS`                     | entries past `TOOL_PASS_MS`                                          |
  | `REVIEW_RUNS`                   | runs older than 30 days                                              |
  | `REVIEW_MARKER`                 | markers older than 90 days that are not queued                       |
  | `ROUTINES_KNOWN`                | routines no longer live (only when the automation list is non-empty) |
  | `CHAT_KIND` and `NEED_ANSWERED` | chats that no longer exist (only when `forkSessionBotsInstalled()`)  |

  It is called from `assistant-review-night.ts`. The commit exports these kind constants from the assistant files: `assistant-chat-kind.ts`, `assistant-outside-turns.ts`, `assistant-review-queue.ts`, `assistant-routine-notice.ts` and `assistant-routines.ts`. The assistant itself is another area's.

**Tests**: `src/main/fork-assistant/assistant-record-pruning.test.ts`. The retry and backoff logic has no test.

**Commits**:

- `56b1ca6d6fd`: adds retry, the quit flush and pruning.
- `5d7510473d9`: decouples the quit flush from a failed profile save and adds the retry backoff and cap.

**Removals / upstream behaviour altered**: Upstream's shutdown flush list gains one entry. No upstream entry changed.

**Gotchas**:

- The shutdown entry must chain on `storeFlush.catch(...)`, not on `storeFlush` alone, or a failed profile save skips the fork save. That bug is what `5d7510473d9` fixed.
- These two commits have no item id in their subjects (see F02).

---

## Verify (replayer checklist)

```
pnpm check:fork-commits                    # informational; needs an `upstream` remote
pnpm verify:localization-catalog
pnpm verify:localization-extraction
pnpm test -- src/main/fork-store/fork-store.test.ts src/main/fork-assistant/assistant-record-pruning.test.ts
pnpm typecheck
```

## Coverage

8 of 8 commits for this section referenced, checked by script against the Appendix A rows for this section: `74a0a479f71`, `8add302bbfe`, `a4e9ae62898`, `a02c918957f`, `b0042f082ed`, `368a3ea7453`, `56b1ca6d6fd`, `5d7510473d9`. Also documents `679315f33d9` (filed in areas file 15; F02a).

## Unverified

- The PR numbers that carried these commits were not looked up.
- I did not run any of the verify commands listed above.
