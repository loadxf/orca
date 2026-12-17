# 10. Usage, artifacts and worker chats

This area covers three loosely related groups of change. First, usage: five Antigravity/mobile-usage commits that are upstream pull requests cherry-picked into the fork before upstream reached them through a merge, a fork-only DeepSeek (`dsh`) balance provider, a per-chat usage line under the composer, and the phone's Usage screen moved into Settings. Second, artifacts on the phone: a paired-phone-only `artifacts.mobileList` RPC that lists the desktop's Orca Cloud artifacts plus the claude.ai pages its chats published with Claude's Artifact tool, read off main in the foreign SQLite reader worker. Third, orchestration worker chats: no composer for a person, a host-enforced read-only rule, a link to the chat that started the worker, background bot runs hidden from agent rows, and the assistant (Willy) allowed to start worker chats only in its own home. One small CLI fix (held-for-owner answers) closes the list.

Replay order: §1 (upstream cherry-picks; or skip them if the base already contains them) → §2 DeepSeek → §3 composer usage line → §4 mobile Usage in Settings → §5–§7 artifacts → §8–§10 worker chats → §11 assistant worker fence → §12 CLI held answers. §3 depends on fork-bots composer context (another area). §8–§11 depend on fork-assistant guards and orchestration worker records from other areas.

## 1. Upstream Antigravity and mobile-usage PRs carried as cherry-picks

**What**: Antigravity usage tracking is on by default with no opt-in disclaimer; polling is gated on stored credentials and on the status item being visible; the Usage popover has an Antigravity account switcher and switching restarts idle sessions quietly instead of a blocking modal; the phone's Home Usage view renders every desktop usage provider automatically.

**This is upstream code, not fork work.** All five commits are `git cherry-pick -x` of stablyai/orca PRs, authored upstream (Jinjing, Kelvin Amoaba), carried in the fork under different SHAs. Verified with `git log upstream/main --grep="#<n>"`: each exists in `upstream/main`, none is an ancestor of the fork point `e3dcf67900e`.

| Fork SHA      | Upstream SHA on `upstream/main` | PR     | Subject                                                                                                        |
| ------------- | ------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------- |
| `0f5d1295f19` | `352560478e3`                   | #54351 | clarify Antigravity usage checking is off by default (copy only, 11 locales + `AntigravityUsageNoticeRow.tsx`) |
| `ae306c9ff0c` | `8ab71e14123`                   | #54408 | enable Antigravity usage tracking by default                                                                   |
| `b9ad9cdd578` | `c118f8a3667`                   | #54524 | guard usage polling on stored credentials and hidden status item                                               |
| `adeb26c56e8` | `e6d56eda6b9`                   | #54977 | mobile Home Usage renders all desktop usage providers                                                          |
| `c64464fa39e` | `89e214cfd94`                   | #55247 | Usage menu switcher and quiet session restarts                                                                 |

**Why**: From the upstream messages: #54408, "Antigravity's updated Terms of Service explicitly support reading usage via unmodified `agy -p /usage` with structured output, so the opt-in gate and disclaimer flow are no longer needed." #55247: saved accounts did not appear in the Usage popover, switching left stale bars, and switching with idle terminals raised a blocking modal. #54977: labels such as "5小时" truncated. Why the fork took them early rather than waiting for a merge: Reason not recorded.

**How** (summary; the upstream PRs are authoritative):

- #54408 deletes `AntigravityUsageSetting.tsx`, `AntigravityUsageDisclaimerDialog.tsx`, `AntigravityUsageMenu.tsx`, `AntigravityUsageNoticeRow.tsx` (+ fixture), `status-bar-provider-visibility.test.ts`; removes the `antigravityUsageEnabled` global setting (`global-settings-types.ts`, `default-global-settings.ts`, `client-settings-params.ts`); moves status-bar UI fields into new `src/shared/rpc-contract/client-ui/client-ui-status-bar-params.ts`; adds the one-shot default flag `_antigravityStatusBarDefaultRestored` (`persisted-ui-state-types.ts`, `status-bar-defaults.ts` table of `[flag, provider]` pairs).
- #54524 adds `src/main/rate-limits/providers/antigravity/antigravity-usage-credential-gate.ts`, macOS keychain presence in `native-macos-credentials.ts`, and tightens `agy-credential-presence.ts` (Linux requires confirmed credentials when `secret-tool` is missing).
- #54977 adds `mobile/src/accounts/usage/usage-window-rows.ts` and `MobileHomeUsageMeter.tsx`; `home-usage-cards.ts` builds one card per provider.
- #55247 adds `service-antigravity-accounts.ts`, `antigravity-account-usage.ts`, `AntigravitySwitcherMenu.tsx`, `account-switch-prompt.ts`, `account-switch-toasts.ts`; `rateLimits` gains an Antigravity per-account target (`rate-limit-types.ts`, `antigravityTarget` in mobile snapshots).

Per-commit notes:

- `0f5d1295f19`: rewords one string in `AntigravityUsageNoticeRow.tsx` and the matching key in 11 renderer locale files to say Antigravity usage checking is off by default.
- `ae306c9ff0c`: turns Antigravity usage tracking on by default, deleting the opt-in setting, disclaimer dialog, usage menu and notice row across 55 files.
- `b9ad9cdd578`: adds the credential gate, macOS keychain presence check and hidden-status-item guard so Antigravity usage is polled only with stored credentials.
- `adeb26c56e8`: makes the phone's Home Usage tab build one card per desktop usage provider, with new usage window rows and a home usage meter.
- `c64464fa39e`: adds the Antigravity account switcher to the Usage menu, per-account usage targets, and quiet restarts of idle sessions after a switch.

**Tests**: `antigravity-usage-credential-gate.test.ts`, `antigravity-usage-fetcher.test.ts`, `native-macos-credentials.test.ts`, `service-disabled-provider-usage.test.ts`, `service-antigravity-accounts.test.ts`, `antigravity-account-switch-sessions.test.ts`, `mobile/src/home/tabs/home-usage-cards.test.ts` (now `mobile/src/home/pages/home-usage-cards.test.ts`).

**Commits**: `0f5d1295f19`, `ae306c9ff0c`, `b9ad9cdd578`, `adeb26c56e8`, `c64464fa39e`. `0f5d1295f19`'s copy is deleted again by `ae306c9ff0c` (the notice row is removed), exactly as upstream did.

**Removals / upstream behaviour altered**: Relative to the fork point, the opt-in setting `antigravityUsageEnabled` and its disclaimer UI are removed, but that matches later upstream. No fork-specific change, with one exception: comparing `git show e6d56eda6b9` and `git show adeb26c56e8` shows the two are identical except one import in `adeb26c56e8`: in `mobile/src/home/tabs/MobileHomeUsageTab.tsx` upstream moves `hasRenderableUsage` out of a grouped import into its own `import { hasRenderableUsage } from '../../accounts/usage/usage-selectors'` line, and the fork's cherry-pick neither removes it from the grouped import nor adds that line.

**Gotchas**:

- On a fresh upstream base at or after `89e214cfd94`, skip all five: they are already there. On an older base, cherry-pick in the table order.
- These files differ from `upstream/main` today. That is later upstream work (e.g. #55766, #57452, #61094, #63369, #67739 on `AntigravitySwitcherMenu.tsx`, `service-antigravity-accounts.ts`, `antigravity-usage-credential-gate.ts`); `git log e3dcf67900e..main` shows only the cherry-pick touching them on the fork side. Take upstream's version on merge.
- Fork commits later in this area (§2, §4) edit the same files (`service-state.ts`, `status-bar-defaults.ts`, `client-ui-status-bar-params.ts`, `MobileHomeUsageTab.tsx`), so apply them after these.

## 2. DeepSeek (`dsh`) balance in usage

**What**: A new usage provider `dsh` shows the DeepSeek account balance (a currency amount, no session/weekly windows) in the desktop status bar, the usage roster/popover, and the phone's Usage and Accounts pages. It has its own status-bar toggle ("DeepSeek usage") in Appearance settings and the status-bar visibility menu.

**Why**: Commit `4586b42da2a`: read the DeepSeek balance "through the DeepSeek Harness sign-in, falling back to DEEPSEEK_API_KEY on the official endpoint"; "balance-only handling is scoped to readings with no usage windows so other providers are unchanged."

**How**:

- Fetcher `src/main/rate-limits/providers/dsh/`:
  - `dsh-usage-credentials.ts` `readDshUsageCredentials()` reads DSH's local credential file under `getDshHome()` (from upstream `src/main/dsh/hook-settings.ts`), YAML-parsed with zod. It reads only two entries: the account record `deepseek-account-platform/default` (a `grant` with `payload.token` and `issuer`, origin `https://platform.deepseek.com`) and the ref `DEEPSEEK_API_KEY`. The secret stays in that file / env var; nothing is stored by Orca.
  - `dsh-usage-fetcher.ts` `fetchDshRateLimits()`: signed-in account → platform wallet endpoint; else API key → `GET https://api.deepseek.com/user/balance`. Unavailable → error text "DeepSeek usage is unavailable. Sign in to DeepSeek Harness (`dsh`) or set DEEPSEEK_API_KEY, then refresh usage."
  - `dsh-balance-response.ts`: `parseDshPlatformBalance`, `parseDshApiKeyBalance` (`balance_infos[].total_balance`), `dshBalanceRateLimits(balance, credentialSource, now)` → `ProviderRateLimits` with `session: null`, `weekly: null`, `extraUsage: { unit: 'currency', balance, currencyCode, ... }`, `usageMetadata.credentialSource: 'dsh-account' | 'api-key'`.
- Service: upstream's `service-muse-usage-fetch.ts` is deleted and generalised into `service-standalone-usage-fetch.ts` (`StandaloneUsageProvider = 'muse' | 'dsh'`, lazy fetcher table, `resolveStandaloneCycleState`, `startStandaloneUsageFetch`). Hook points edited: `service-full-cycle-application.ts`, `service-polling.ts`, `service-result-policy.ts`, `service-state.ts`, `service-types.ts`, `provider-usage-gate.ts`, and `provider-usage-policy.ts` (accounts).
- Shared shapes: `'dsh'` added to the provider union and `RateLimitState.dsh: ProviderRateLimits | null` in `rate-limit-types.ts`; `dsh: null` in `rate-limit-state-factory.ts`; `'dsh'` in `ui-chrome-types.ts`; status-bar default list and one-shot flag `_dshStatusBarDefaultAdded` in `status-bar-defaults.ts` / `persisted-ui-state-types.ts` / `client-ui-status-bar-params.ts`; `wsl-move-ui-dispositions.ts` entry; `usage-provider-windows.ts` and `status-bar-usage-format.ts` handle balance-only readings.
- Renderer: `StatusBarProviderSegment.tsx` renders a balance, `UsageRosterPanel.tsx`, `provider-usage-panel.tsx`, `provider-extra-usage-section.tsx`, `UsageErrorAlert.tsx`, `owner-usage-rate-limits.ts`, `usage-provider-settings-target.ts`; toggles in `AppearanceStatusBarToggles.tsx`, `StatusBarVisibilityMenu.tsx`, `status-bar-provider-visibility.ts`, `use-status-bar-controller.ts`; search entry `appearance-status-bar-dsh-toggle-search.ts` registered in `appearance-status-bar-search.ts`. Copy in `src/renderer/src/i18n/fork-en.json` (`usage.*`, toggle title "DeepSeek usage").
- Mobile: `mobile/src/accounts/usage/usage-balance.ts` `readBalanceOnlyUsage(limits)` returns `{ amount, currencyCode }` only when the reading has no windows; `UsageBalanceLine.tsx`; used by `usage-selectors.ts`, `provider-account-sections.tsx`, `MobileHomeUsageView.tsx`, `home-usage-cards.ts`.

**Tests**: `src/main/rate-limits/providers/dsh/dsh-balance-response.test.ts`.

**Commits**: `4586b42da2a`.

**Removals / upstream behaviour altered**: Deletes upstream `src/main/rate-limits/service/service-muse-usage-fetch.ts`; Muse now goes through `service-standalone-usage-fetch.ts` with unchanged behaviour (intent per commit; not separately tested here).

**Gotchas**: Upstream still has and edits `service-muse-usage-fetch.ts` (e.g. `89dc0c7b31d`, #53525); any upstream change there must be ported into `service-standalone-usage-fetch.ts`. The rate-limit unions and status-bar defaults are high-churn upstream files.

## 3. Chat provider usage under the composer

**What**: Under a bot/fork chat's composer, after the project line, the chat shows its provider's usage, e.g. "Codex usage 5h 23% · wk 41%", for Claude, Codex, Antigravity, Grok, Cursor and Kimi chats, on desktop and phone.

**Why**: Commit `3f6e7bc363a` states the behaviour only. Reason not recorded beyond that.

**How**:

- `src/shared/fork-bots/chat-usage-summary.ts`: `chatAgentUsageSlot(agent)` maps agent id → `RateLimitState` slot (`claude|codex|antigravity|grok|cursor|kimi`, else null); `chatUsageSummary(limits)` joins session/weekly/monthly windows as `formatWindowLabel(windowMinutes) + round(usedPercent)%` with `·`.
- Desktop: `NativeChatComposerDetails.tsx` `useChatUsageSummary()` reads `useForkChatComposerContext()`, only for `target.kind === 'local'` (a remote host's usage is not read here), from `state.rateLimits[slot]`; label key `usageLabel` "{{provider}} usage {{summary}}" in `fork-en.json`.
- Mobile: `mobile/src/fork-bots/use-mobile-chat-usage-summary.ts` `useMobileChatUsageSummary`, rendered in `MobileChatProjectFooter.tsx`; agent passed via `mobile-fork-chat-context.tsx`; copy in `mobile/src/i18n/locales/en.json`.

Per-commit notes:

- `3f6e7bc363a`: adds `chat-usage-summary.ts` and renders the chat provider's usage windows after the project line under the composer on desktop and phone.

**Tests**: None added.

**Commits**: `3f6e7bc363a`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Depends on the fork composer context and project footer from the bots area.

## 4. Mobile: Usage moved into Settings

**What**: The phone's Settings gains a "Usage" row (gauge icon) that opens the usage view as its own screen with a back button.

**Why**: Commit `98c59287ac2`: Home stays mounted under Settings and keeps each computer's usage stream, so it publishes its computers, states and totals for the screen, which reads the streamed usage from the query cache. Why move it at all: Reason not recorded.

**How**:

- Route `mobile/app/usage.tsx` (default export `MobileUsageScreen`), registered in `mobile/app/_layout.tsx` as `<Stack.Screen name="usage" options={{ headerShown: false }} />`.
- `mobile/src/settings/mobile-settings-menu-items.ts`: item `id: 'usage'`, label `settings.menuItems.usage`, `onPress: () => push('/usage')`.
- `mobile/src/home/usage/home-usage-facts.ts`: `publishHomeUsageFacts({ hosts, connectedHosts, hostStates, hostLastConnected, stats })` / `useHomeUsageFacts()`, a small module store; `MobileHomeScreen.tsx` publishes from a `useEffect`.
- `mobile/src/home/usage/MobileUsageScreen.tsx` renders the usage view (`MobileHomeUsageView` on main) with `onBack`; the page header gained an optional `onBack` leading `NavBarButton` (`ChevronLeft`).

**Tests**: None added.

**Commits**: `98c59287ac2`.

**Removals / upstream behaviour altered**: The Home usage tab is now reached from Settings. Later commit `441d22c3550` (another area) renamed `mobile/src/home/tabs/*` to `mobile/src/home/pages/*` (`MobileHomeUsageTab` → `MobileHomeUsageView`, `MobileHomeTabHeader` → page header); use the final names.

**Gotchas**: The screen depends on Home staying mounted beneath Settings; if Home unmounts, the facts go stale.

## 5. `artifacts.mobileList`: a paired phone lists the desktop's artifacts

**What**: A paired phone can page through the desktop's Orca Cloud artifacts.

**Why**: Commit `25dff57c807`: the shared `artifacts.list` also accepts an API URL and a token, "which a phone has no reason to send"; `mobileList` takes only a cursor. `1bb2a174505`: send only the fields the phone lists rather than whatever the cloud reply holds.

**How**:

- `src/shared/rpc-contract/artifacts/artifacts-params.ts`: `MobileListOptions` (`cursor` optional); catalog entry in `rpc-params-catalog.generated.ts` (regenerate, don't hand-edit).
- `src/main/runtime/rpc/methods/artifacts/artifacts.ts`: `defineMethod({ name: 'artifacts.mobileList', permission: 'workspace', params: MobileListOptions })` calling `runtime.listArtifacts({ cursor })`, then mapping each item to `{ artifact: { slug, title, originalFileName, updatedAt }, shareUrl }`.
- Allowed for phones in `runtime-rpc-mobile-paired-desktop-methods.ts`.
- `src/main/fork-assistant/command-classification.ts`: `artifacts: 'mobileList update'` so the assistant treats it as a read (`7b9c47ab12c`).

**Tests**: None specific.

**Commits**: `25dff57c807`, `1bb2a174505` (field allowlist), `7b9c47ab12c` (classification; same commit also see §10 notes).

**Removals / upstream behaviour altered**: None; `artifacts.list` unchanged.

**Gotchas**: Adding an RPC method requires the paired-desktop allowlist and assistant command classification, or the phone/assistant guards refuse it.

## 6. Mobile Artifacts page: honest states and safe links

**What**: The phone's Artifacts page shows per-computer full empty states for signed out, not set up, too old ("Update Orca") and failed; only HTTPS links on Orca's own sites open; "Show more" loads one page at a time and reports failure; a page read for a list a refresh has replaced is dropped.

**Why**: Commit `8d0dfa03f0f`: an older computer refuses the method at its phone allowlist, which should read as "Update Orca" rather than a failure "Try again can't fix"; "a computer can't list a lookalike page".

**How**: `mobile/src/home/menu/artifacts/mobile-artifacts-read.ts`: zod `ArtifactListReplySchema` (`ok` / `reconnect-required` / `unconfigured` / `failed`), deferred RPC op `artifacts.mobile-list` → `artifacts.mobileList`; `readMobileArtifacts()` returns `{ kind: 'update-needed' }` when the host lacks the method; link check `url.protocol === 'https:'` and host `onorca.dev` / `orca.dev` or a subdomain. `MobileHomeArtifactsPage.tsx` renders states; copy in `mobile/src/i18n/locales/en.json`.

**Tests**: None added.

**Commits**: `8d0dfa03f0f`.

**Removals / upstream behaviour altered**: None (the page itself is fork; see artifacts area).

**Gotchas**: None recorded.

## 7. claude.ai pages published from chats, read in the SQLite reader worker

**What**: `artifacts.mobileList`'s first page also returns pages this computer's chats published with Claude's Artifact tool. The phone shows them under "Published from chats" with a button to open the chat. A cloud failure does not hide them.

**Why**: Commit `ed6567022f0` states the feature. `0a46cc106ae`: the first version ran synchronous SQLite and fs reads on main, "which the main-blocking ratchets reject", so the scan moved to the existing foreign SQLite reader worker.

**How**:

- Row parsing `src/main/artifacts/chat-artifacts/chat-artifact-publish-result.ts`: `readChatArtifactPublish(sessionId, payloadJson)` accepts a journal `tool-call` row named `Artifact` whose output head starts `Published|Republished|Created|Updated`, extracts only links matching `https://claude.ai/(code/)?artifact/<8-64 id chars>`, title from `input.title` or the file name; `newestDistinctChatArtifacts()` dedupes.
- Worker reader `src/main/foreign-sqlite-readers/readers/chat-published-artifacts.ts`: incremental scan of `journal_items` (`kind = 'tool-call'`, `rowid > last`), restarts if the journal was rebuilt/rewound (identity mark of the last row), looks up chat name via `json_extract(record_json, '$.conversationName')`. Request kind `chatPublishedArtifacts` in `foreign-sqlite-reader-protocol.ts`, dispatched in `foreign-sqlite-reader-dispatch.ts`, client in `foreign-sqlite-reader-client.ts`, reply validation in `chat-published-artifacts-result.ts` (`ChatArtifactIndexState`, `ChatArtifactListing`).
- Main side `chat-published-artifact-index.ts`: `listChatPublishedArtifacts(dbPath = journalDomainDatabasePath(getProfileUserDataPath()))` keeps `state` across worker idle restarts and coalesces concurrent calls (`inFlight`). `artifacts.ts` `readChatArtifactsForPhone()` lazy-imports it, never throws (returns `[]`), and the handler uses `Promise.allSettled` so the reply carries `chatArtifacts` on `ok`, non-ok and `failed` (`message: 'Orca Cloud artifacts could not be listed.'`). Chat artifacts ride the first page only.
- `foreign-sqlite-reader-spawn.ts`: `readChatPublishedArtifactsInWorker`; the worker entry is now located once with `fs/promises` `access` instead of `existsSync` per spawn, retried if missing.
- Ratchets: `config/main-blocking-helper-baseline.txt` lowered (spawn 6→removed, `cursor-auth.ts` 4→3, `opencode-go-api-key-source.ts` 3→1, `structured-agent-runtime-registrations.ts` 3→2, `server-opencode-binder.ts` and `opencode-acp-connection.ts` lines removed); `config/main-sync-fs-baseline.txt` drops the spawn line.
- Phone: `ChatArtifactSchema` in `mobile-artifacts-read.ts` (`url, title, publishedAt, chat: { sessionId, name, workspaceId, executionHostId } | null`; malformed entries drop alone; only `https://claude.ai` artifact paths open), `MobileHomeChatArtifactsGroup.tsx`, wired in `MobileHomeArtifactsPage.tsx`.

**Tests**: `src/main/artifacts/chat-artifacts/chat-artifact-publish-result.test.ts`; main-blocking and sync-fs ratchets.

**Commits**: `ed6567022f0` (main-thread first version), `0a46cc106ae` (moves scan to worker; final shape).

**Removals / upstream behaviour altered**: Upstream `foreign-sqlite-reader-spawn.ts` no longer calls `existsSync` per spawn (affects all upstream worker callers).

**Gotchas**: Do not replay `ed6567022f0`'s synchronous index alone; the ratchets fail. Upstream edits the foreign-sqlite-reader files when it adds readers; protocol union and dispatch are merge hot spots.

## 8. Worker chats get no composer

**What**: A chat run by an orchestration worker (a bot's or another agent's) shows a note telling the person to message the bot or agent that started it, instead of a composer, on desktop and phone.

**Why**: Commit `42c2a9701d6`; code comment: "A worker's chat is driven by its bot or parent agent, so the person gets no composer there."

**How**:

- Desktop: `src/renderer/src/components/fork-bots/WorkerChatNote.tsx` `WorkerChatNote`; `NativeChatStructuredSession.tsx` computes `workerChat` and passes it to `NativeChatStructuredDockFooter.tsx`, which renders the note instead of the composer. `NativeChatResolvedView.tsx` (terminal-backed chat view) hides the composer when `selectVisibleAgentOrchestration(s)[paneKey] !== undefined`.
- Mobile: `mobile/src/fork-bots/MobileWorkerChatNote.tsx`, used in `MobileNativeChatView.tsx`; `mobile-worker-auto-close.ts` `isMobileWorkerChat`.
- Copy: `fork-en.json`, mobile `en.json`.

**Tests**: None in this commit.

**Commits**: `42c2a9701d6`.

**Removals / upstream behaviour altered**: Upstream shows a composer in every chat; the fork hides it for workers.

**Gotchas**: Live orchestration state alone forgets workers after the dispatch ends; §9 adds the host record.

## 9. Host-enforced read-only worker chats; background runs hidden

**What**: The host refuses a person's message, queued message, conversation command, goal or rewind sent to a worker's chat from any client. The bot or agent running the worker still talks to it; a person can still answer a question or approval the worker raised and can press Continue after a usage limit. Clients also ask the host whether a chat is a worker, so a finished or restarted worker stays composer-less. Bot background runs (Look around, Tidy-up, the assistant's checks) never get an agent row.

**Why**: `8f3c467dde1`: a worker "takes its instructions from the bot that runs it, not from a person"; the host's worker record "outlives the dispatch and a restart". `f12d5f76b9f` (from an adversarial review): background runs still got a row while their agent ran because the check sat behind the "agent not running" gate; `threadGoal` must be refused; reads and the fixed Continue must be allowed; a person's send must never create the orchestration database.

**How**:

- `src/main/runtime/orchestration/workers/worker-chat-read-only.ts`: `SENDS_WORDS` = `agentSession.send`, `agentSession.queuedMessageSend`, `agentSession.queuedMessageUpdate`, `agentSession.conversationCommand`, `agentSession.threadGoal`, `agentSession.rewind`. `assertNotTypingIntoWorker(request, context, isWorker)` skips agent callers (`isAgentRpcCaller`) and `continuesAfterUsageLimit(params)` (single text block equal to `NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE` with `usageLimitContinuationOfTurnItemId`), uses `namedSessions(params)` from `assistant-chat-inbox.ts` (exported for this), throws `WORKER_CHAT_REFUSAL` ("worker_chat_read_only: ...").
- Hook: `src/main/runtime/rpc/rpc-call-context.ts` `finishAssistantGuards()` calls it after the assistant guards, with `isWorker = resolveStructuredWorkerIdentityForSession(sessionId, context.runtime.getExistingOrchestrationDb()) !== null` (existing DB only).
- RPC `orchestration.workerAutoClose` (upstream method in `worker-keep-open.ts`) now also returns `worker: boolean` when called with `sessionId`. Shared reader `readWorkerChatReply()` in `src/shared/orchestration/workers/worker-auto-close.ts`. Clients: renderer `useHostWorkerChat(target, sessionId)` in `src/renderer/src/runtime/agent-orchestration/worker-auto-close.ts` (`NativeChatStructuredSession` uses `useHostWorkerChat(...) || liveWorker`); mobile `useMobileWorkerChatKnown` in `mobile-worker-auto-close.ts`.
- Background runs: `structured-agent-session-host-status-feed.ts` `rowRetired` now checks `backgroundRun?.(sessionId)` first, before the child/retired-tab condition.

**Tests**: `src/main/runtime/orchestration/workers/worker-chat-read-only.test.ts`.

**Commits**: `8f3c467dde1`, `f12d5f76b9f` (tightens method set, allows Continue, existing-DB only, background-run fix).

**Removals / upstream behaviour altered**: People can no longer type into worker chats via RPC. Upstream `orchestration.workerAutoClose` reply gains fields (older clients ignore them). Upstream `rowRetired` ordering changed.

**Gotchas**: Keep the DB lookup on `getExistingOrchestrationDb()`; `getOrchestrationDb()` would create one on a person's send. Any new upstream method that sends words into a chat must be added to `SENDS_WORDS`.

## 9a. Durable `worker` flag on worktree agent rows (host half of `a038db99b92`)

**What**: Each agent row the host returns from `worktree.ps` now carries `worker: true` when the orchestration record says that row is a worker, even after the Dispatch that started it has aged out of the live orchestration projection and `parentPaneKey` is gone. Clients use it to keep workers out of "main chat" lists. The phone side of the same commit (Home Recents, All chats and menu search list main chats only; bot rows start a new chat; Projects groups collapse) is documented in area 09, not here.

**Why**: From the commit message: "Recents, All chats and menu search leave out workers, using a durable worker flag the host now sets on agent rows (read-only lookups; owned worker terminals only)." Code comments add that the reads must be read-only because "a listing must never register a released worker again", and that a user's own terminal handed a Dispatch, or a new process in a settled worker's pane, is not a worker.

**How**:

- Contract: `src/shared/worktree/catalog/runtime-worktree-contracts.ts`, type `RuntimeWorktreeAgentRow`, gains optional `worker?: true` after `parentPaneKey`. Old hosts omit it, so clients must treat absence as "not known to be a worker".
- New read-only identity lookup: `src/main/runtime/orchestration/terminal-authority/structured-sessions/structured-worker-identity-read.ts` exports `readStructuredWorkerIdentityForSession(sessionId, db)`. It mirrors upstream's `resolveStructuredWorkerIdentityForSession` but never registers: it checks `structuredWorkerIdentities.getBySessionId(sessionId)`, then the canonical root (`canonicalOrcaSessionId` when `isOrcaSessionId`), then the durable row via `db.getWorkerTerminalResourceByProcessIncarnation(structuredWorkerProcessIncarnation(root))`, converted with `structuredWorkerIdentityFromRow` without adding it to the registry.
- New store query: `src/main/runtime/orchestration/db/worker-terminal/worker-terminal-resource-store.ts` adds `getWorkerTerminalResourceByPaneKey(paneKey)` (newest row on the pane by `updated_at`, because the pane key follows a terminal across a handle remint), listed in `WorkerTerminalResourceStoreMethods` and attached in `attachWorkerTerminalResourceStore`.
- New reader: `src/main/runtime/workspaces/process-listing/runtime-worktree-worker-record.ts` exports type `WorkerRecords` (`chat(sessionId)`, `terminal(source)`) and `workerRecordReader(db)`. `chat` returns `readStructuredWorkerIdentityForSession(...) !== null`. `terminal` returns false unless the DB exists and `hasAnyDispatchContexts()`; it looks up the resource by `terminalHandle`, else by `paneKey`, and accepts it only when `isWorkerOwnedTerminal`: `ownership_state === 'owned'`, not `released`, not `retained` with `retained_reason === 'identity_unproven'`, and (when the row has a `ptyId`) `process_incarnation` starts with `${ptyId}:`. Both lookups swallow errors and return false.
- Row builder: `src/main/runtime/workspaces/process-listing/runtime-worktree-agent-rows.ts` `attachRuntimeWorktreeAgentRows` takes a new optional arg `workerRecords`; private `isRecordedWorker(source, records)` uses `records.terminal` for terminal rows and `records.chat` for structured rows (session id from `structuredAgentSessionIdFromTabId(source.tabId)` or `source.orcaSessionId`). The row gets `worker: true` when a live orchestration entry exists or `isRecordedWorker` is true.
- Hook into upstream listing: `src/main/runtime/workspaces/process-listing/workspace-process-listing.ts` (`OrcaRuntimeWithGetWorktreePs`) passes `workerRecords: workerRecordReader(this.getExistingOrchestrationDb())`, so a listing never creates an orchestration DB.
- Polled projection made read-only too: `src/main/runtime/rpc/methods/orchestration/worker/session-worker-projection.ts` `projectSessionWorker` replaces `structuredWorkerIdentities.rehydrate(resource)` with `structuredWorkerIdentityFromRow(resource)`, so polling a released worker no longer re-registers it.
- Later reuse: `readStructuredWorkerIdentityForSession` is also called from `worker-keep-open.ts` and `session-lifecycle/projection/mobile-session-chat-roles.ts` (commits `fb9433b91ad`, `786e9dad920`, other areas).

**Tests**: `src/main/runtime/orchestration/terminal-authority/structured-sessions/structured-worker-identity-read.test.ts` ("reads a released worker from its durable row without registering it again"). The flag's client use is tested by `mobile/src/home/menu/recent-chats.test.ts` (area 09). No unit test for `workerRecordReader` or `isRecordedWorker`.

**Commits**: `a038db99b92` (host files above; mobile files in area 09).

**Removals / upstream behaviour altered**: Upstream's `projectSessionWorker` re-registered a released structured worker on read (`rehydrate`); it no longer does. The `worktree.ps` row shape gains an optional field.

**Gotchas**: Apply after §9 (the worker record and `getExistingOrchestrationDb` usage). Never switch the listing to `getOrchestrationDb()` or `rehydrate`: listings are polled and would create a DB or resurrect released workers. `runtime-worktree-agent-rows.ts` and `workspace-process-listing.ts` are upstream files that change often.

## 10. Link a worker chat's note to the chat that started it; Finalize Chat test settling

**What**: The worker note offers "Open the chat that started it", the first non-worker chat or terminal agent up the dispatch chain.

**Why**: Commit `fb9433b91ad` states the behaviour; a missing parent is asked again instead of cached.

**How**: `src/main/runtime/rpc/methods/orchestration/worker/worker-chat-parent.ts` `workerChatParent(db, identity, liveHandle)`: follows `creator_dispatch_id` up to `MAX_CREATOR_HOPS = 8`, else the run's coordinator (`currentRunCoordinatorOrcaSessionId`), terminals named by their pane's live handle. `orchestration.workerAutoClose` returns `parent` (`WorkerChatParent = AgentMessageSender['party']`, read by `readWorkerChatParent`). Renderer `useHostWorkerChatParent`; desktop `WorkerChatNote.tsx` and `MobileWorkerChatNote.tsx` open it as mail opens a sender.

`7b9c47ab12c` also: `FinalizeChatMenuItem.tsx` no longer adds its own divider (so the agent-row menu differs from the card header's by the Delete group alone), and `mobile/src/bots/MobileBotChatRows.test.tsx` stubs the long-press sheet.

**Tests**: `worker-chat-parent.test.ts`; `MobileBotChatRows.test.tsx`.

**Commits**: `fb9433b91ad`, `7b9c47ab12c`.

**Removals / upstream behaviour altered**: None beyond §9's reply extension.

**Gotchas**: A restart reissues terminal handles; always resolve via `getTerminalHandleForPaneKey`.

## 11. Willy starts worker chats in its home; fenced commands; new bot chats open on the phone

**What**: The assistant may start worker chats in its own home (`worker-start --keep-open` without `--worktree`, `--terminal`, `--on`); starts elsewhere, and commands that type into other agents' chats, stay refused. A new bot chat's tab reaches the calling phone before the reply, and the phone retries an open that arrives before the tab, so "chat not available yet" no longer shows.

**Why**: Commit `6cf66411866` (plan items 10 and 9).

**How**:

- `src/main/fork-assistant/assistant-worker-fence.ts`: `ASSISTANT_WORKER_HOME_ONLY`; `startsWorkerElsewhere(params)` (flags `on`, `terminal`, `crossStoreParent`, `adoptTaskId`, or `worktree` `new-child`/`new-top-level`); `assistantStarting(forkCaller, callerSession, bots)` returns the home workspace (null for owner or verified owner turn); `followsUpOwnWorkerChat`; `assertAssistantWorkerPlacement` throws `OrchestrationError('forbidden', ...)`. Called from `local-worker-start-dispatch.ts` `createLocalWorkerStartDispatch`.
- `assistant-not-coding.ts`: removes `orchestration.workerStart` from the refused list, adds `agent.launchReplay`, `terminal.createAgentSession`, `terminal.ensureAgentSession`, `orchestration.federationAttachStart`, `terminal.split`, `agentTeams.prepareLaunch`, `agentTeams.tmuxCompat`; refuses any `TYPES_INTO_CHAT` method naming a non-assistant session; checks `startsWorkerElsewhere` before routing. `TYPES_INTO_CHAT` exported from `assistant-chat-inbox.ts`. Rules text in `assistant-rules.ts` rewritten accordingly.
- Phone open: `src/main/bots/bot-chat-caller-tab.ts` `showBotChatToCaller(context, bot, sessionId)` (paired-device, non-agent callers only; republishes via `showBotSessionTab` if needed; never fails the call), used in `bots.ts` and `bots-kickoff.ts`. `apply-mobile-session-tab-navigation.ts` awaits delivery of the created tab with `CREATED_TAB_DELIVERY_BUDGET_MS = 2_000`; `session-tabs-change-publication.ts` returns the delivery promise. Mobile: `use-mobile-structured-session-opening.ts` outcome `'unreachable'` with `retriesUnreachable`; `use-notification-pane-navigation.ts` retries.

Per-commit notes:

- `6cf66411866`: adds `assistant-worker-fence.ts`, lets Willy start keep-open worker chats only in its home, fences chat-typing commands, and delivers new bot chat tabs to the calling phone before the reply.

**Tests**: `src/main/fork-assistant/assistant-not-coding.test.ts`.

**Commits**: `6cf66411866`.

**Removals / upstream behaviour altered**: Upstream `session-tabs-change-publication` deliver call is now awaited (bounded) for caller-created tabs.

**Gotchas**: The fence must run before `--on` routing to a paired server. Depends on the assistant area (`assistant-owner-turn`, `assistant-task-workspace`, `assistant-mark`).

## 12. CLI prints a held answer instead of crashing

**What**: `orca bot reply`, `orca automations create/update` and webhook saves print the held-for-owner message ("Not done yet ... don't retry") when the owner must approve first, and do nothing further.

**Why**: Commit `5de9c58e4e1`: those commands read their command's own result before printing, so a `{heldForOwner}` answer crashed them.

**How**: `src/cli/output/command-result-output.ts` adds `HeldForOwnerStop`, `stopIfHeld(response)`, `printIfHeld(response, json)` around `heldForOwnerMessage` (`src/shared/fork-assistant/assistant-asks.ts`). `bot-reply.ts` chains `.then(stopIfHeld)` and catches `HeldForOwnerStop`; `automations.ts` and `webhooks.ts` use `printIfHeld`; `automation-bot-create.ts` skips linking when held.

**Tests**: None added.

**Commits**: `5de9c58e4e1`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Depends on the assistant ask/hold mechanism (plan 5.2) from another area.

## Coverage

20 of 20 commits from areas file 10 referenced (checked by script against the Appendix A rows for this section, and each described in a prose clause per `check-prose-coverage.py`). Also documents the host half of `a038db99b92` (filed in areas file 15; §9a).

## Unverified

- The exact DSH platform wallet endpoint path in `dsh-usage-fetcher.ts` beyond the origin `https://platform.deepseek.com` was not read.
- That Muse usage behaviour is unchanged after `service-standalone-usage-fetch.ts` replaced `service-muse-usage-fetch.ts` (no test seen for it).
- Why the fork cherry-picked the five upstream PRs ahead of a merge.
