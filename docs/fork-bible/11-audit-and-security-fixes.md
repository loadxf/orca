# 11. Audit and security fixes

This area covers one very large correctness commit and a set of narrow security and robustness fixes made the next day. `408e92013ad` (2026-12-12) fixed the defects confirmed by a full-codebase audit. It touched 160 files (+11,568 / -1,350) in desktop main, renderer, shared, runtime/RPC, daemon/SSH/WSL, persistence, git/forges, fork bots/assistant, plugins/browser/updater, the cloud relay, mobile transport and the Rust terminal host. The eight follow-up commits from 2026-12-13 harden forge credential handling (R7a-R7c), browser file-transfer staging, bot-home containment for the assistant read guard, the AI vault search writer, cmd resume quoting, agent-hook URL parsing, git symlink detection and remote-runtime recipe pipes. Most of these fixes are local. A replayer can apply them in almost any order after the fork features they patch, which are fork bots, the assistant, AI vault and remote runtime. The exceptions are noted under Gotchas.

---

## 1. The 54-bug audit commit (`408e92013ad`)

**What**: 54 confirmed defects are fixed, each with a regression test (BRT) that fails before the fix and passes after.

**Why**: This is the whole commit message: "Fixes 1 critical, 33 high, and 20 medium confirmed defects across desktop main, renderer, shared, runtime/RPC, daemon/SSH/WSL, persistence/SQLite, git/forges, fork-bots/assistant, plugins/browser/updater, cloud relay, mobile transport, and Rust terminal-host. Verified with red->green BRTs, check:changed (48/48), cargo test/check, cloud, and mobile gates." The audit report it refers to is not in the repo, and no PR was found (searched `loadxf/orca`). Per-fix reasons below come from test names and code comments in the diff.

**The list below is derived, not enumerated.** The commit message gives counts only. It does not number the bugs or give their severities. I rebuilt the table from the diff, one row per distinct defect: each row pairs a source change with the new or extended test that pins it. That gives 59 rows, not 54. The auditor's grouping is unknown, so some of these rows were probably one audit item, for example the two copy-containment rows and the two GitLab host rows. A few renderer changes have no test. Only six fixes carry audit IDs, in their test `describe` titles: C25-C30. Severity per row is not recorded.

### 1.1 Cloud relay (`cloud/apps/`)

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 1 | `cloud/apps/relay-ingress/src/proxy.ts` | During WebSocket upgrade, `await outboundHeaders(req, true)` (async signing) could finish after the client disconnected or after drain started. The proxy then dialled upstream, leaked a tunnel and stalled drain. The HTTP path likewise proxied for a request that had already been destroyed. | Track `clientClosed` with a `once('close')` listener around the await. After signing, return if the client is closed, destroyed or not writable. While `draining`, answer `503 Service Unavailable` with no upstream dial. The `client`/`upstream` close handlers are registered only after the dial. On the HTTP path, signing happens before the request is built, and the proxy returns if `req.destroyed \|\| res.destroyed`. | `cloud/apps/relay-ingress/src/proxy-upgrade-disconnect.test.ts` |
| 2 | `cloud/apps/relay/src/connections/host-session-registry.ts` | In `acceptHostData`, a failed connection-basis write followed by a failing `store.failReservation` rejected the whole path. The phone socket stayed open and the ledger reservation was never released. | Call `this.failReservationBestEffort(...)` instead of awaiting `failReservation`, and call `pending.capacityReservation?.release()` first. | `cloud/apps/relay/src/connections/host-session-registry-basis-failure.test.ts` |
| 3 | `cloud/apps/relay/src/relay-server.ts` | `new URL(request.url ?? '/', config.publicUrl)` accepted scheme-relative (`//host`) and `/\` targets. Malformed URLs threw, crashing the upgrade handler and leaking admission units. | New `parseUpgradeUrl(rawUrl, publicOrigin)`: the target must start with `/`, but not `//` or `/\`, and it must resolve to the same origin. Otherwise the handler calls `rejectUpgrade(socket, 400, 'Bad Request')`. | `cloud/apps/relay/src/relay-server-upgrade-url.test.ts` |

**These three fixes are not live for fork users.** The fork's desktop and phone still talk to stock Orca's cloud hosts: `https://relay.onorca.dev` (`PRODUCTION_RELAY_DIRECTOR_URL` in `src/main/orca-profiles/cloud-auth/profile-cloud-auth-config.ts`), `https://login.onorca.dev` (`PRODUCTION_API_BASE_URL`, same file), `https://push.onorca.dev` (`src/main/runtime/push/push-gateway-origin.ts`) and `https://share.onorca.dev` (`src/main/artifacts/artifact-cloud-config.ts`). Those servers run upstream's relay code, not this commit's `cloud/apps/relay*` changes. The fixes take effect only if the fork deploys and points at its own relay.

`.gitleaksignore` (added by `50ddd4a950e`, which is not in this area's list): two fixtures from this commit tripped the Gitleaks `generic-api-key` rule. They are fake keys, and the commit subject calls them "verified relay test fixtures". Entries, verbatim:
```
408e92013ad9947dbe192aafaa4c827782a64bb3:cloud/apps/relay/src/connections/host-session-registry-basis-failure.test.ts:generic-api-key:142
408e92013ad9947dbe192aafaa4c827782a64bb3:cloud/apps/relay/src/relay-server-upgrade-url.test.ts:generic-api-key:55
```
These entries are keyed to the full commit SHA. If you replay with a different SHA, regenerate them, or keep the fixture strings and add new entries.

### 1.2 Mobile transport (`mobile/src/transport/`)

| # | File | Bug | Fix | Test |
|---|---|---|---|---|
| 4 | `relay/mobile-relay-rpc-session.ts` | `confirmResume`: if the session closed or the socket dropped while `capsPromise` was pending, the session still moved to `connected` and started the liveness watchdog. | Factored `teardown(error, nextState)` and `fail(error)`. After the caps await, the state is checked again and the session stays disconnected if it closed. If capabilities never answer, the session still reaches connected once the timeout passes (code comment: "an unanswered advisory must not keep a slow relay from ever reaching connected"). | `relay/mobile-relay-rpc-session.test.ts` |
| 5 | `rpc/rpc-staged-reply-read.ts` | `rpc.readStagedReply` part reads dropped `options.envelope`, so `executionHost` was lost on paired-server reads. | Spread `envelope` into each part request. | `rpc/rpc-staged-reply-read.test.ts` |

### 1.3 Rust terminal host

| # | File | Bug | Fix | Test |
|---|---|---|---|---|
| 6 | `native/orca-terminal-host/src/session.rs` | Handover restore fed scrollback, then the snapshot, then the rehydrate sequences. With the alt screen active, this blanked alt-screen content, leaked it into normal scrollback, corrupted wrapped rows and clobbered the SGR pen. | New `split_alt_screen_rehydrate` splits the rehydrate string after the first `CSI ? 1049/1047/47 h`. New `restore_handover_emulator` feeds, in order: scrollback, the pre-snapshot rehydrate plus `ESC[H`, the snapshot, then the post-snapshot rehydrate. | In-file `#[test]`s `handover_emulator_restore_preserves_alt_screen_normal_scrollback_pen_and_modes` and `handover_emulator_restore_preserves_normal_screen_and_alt_pending_wrap` |

### 1.4 AI vault

| # | File | Bug | Fix | Test |
|---|---|---|---|---|
| 7 | `src/main/ai-vault-search/worker/session-search-worker-entry.ts`, `session-search-worker-reader.ts` | A failed reader open left the SQLite handle open, which locked the DB file. A failed reopen kept the previous reader and engine. | The reader open is moved into `session-search-worker-reader.ts`. It closes the handle on failure, and closes the previous reader and clears the engine. | `session-search-worker-reader-open.test.ts` |
| 8 | `src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-entry.ts` | The process entry crashed on fork-coverage requests. | It now handles fork-coverage requests, keeps serving later requests, and exits 1 on a malformed request that has no `sourceSessionId`. | `session-scanner-opencode-sqlite-process-entry.test.ts` |

### 1.5 Git forges and hosted remotes

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 9 (C26) | `src/main/azure-devops/azure-devops-api-request.ts`, `pull-request-creation.ts`, `repository-ref.ts` | The PAT or Bearer token was sent to any http(s) `/_git/` remote when `ORCA_AZURE_DEVOPS_API_BASE_URL` was unset. | Auth is attached only for Azure DevOps Cloud origins, and for a configured base URL or collection ancestor. `*.visualstudio.com` remotes are upgraded to https and nested subdomains are rejected. | `azure-devops-api-request.test.ts` |
| 10 (C28) | `src/main/bitbucket/client.ts`, new `branch-pull-request-selection.ts` | A more recently updated MERGED or DECLINED PR hid an active OPEN PR on the same branch. | Active PRs are preferred. If a full mixed-state page holds only terminal PRs, the client falls back to a `state=OPEN` query. | `src/main/bitbucket/client.test.ts` |
| 11 (C25) | `src/main/gitea/client.ts`, new `gitea-api-request.ts`, `pull-request-creation.ts` | `ORCA_GITEA_TOKEN` was sent to arbitrary remotes when `ORCA_GITEA_API_BASE_URL` was unset, and over plaintext http to non-loopback hosts. | `getGiteaAuthConfig`, `hasTrustedGiteaTokenConfig`, `giteaAuthHeadersForUrl`, `parseTrustedGiteaBaseUrl`. A token without a base URL counts as unauthenticated and PR creation is refused. Public reads stay unauthenticated. | `src/main/gitea/client.test.ts` (C25 block), `pull-request-creation.test.ts` |
| 12 (C29) | `src/main/gitea/client.ts`, `src/main/source-control/forge-provider.ts` | A merged or closed PR shadowed an open one. A stale implicit merged PR still showed after HEAD moved on a reused branch. | Open or draft PRs are preferred. When the 250-PR `state=all` window is full, the client scans `state=open`. `forge-provider.ts` now passes `currentHeadOid` into the hosted-review execution args. | `src/main/gitea/client.test.ts` (C29 block) |
| 13 (C27) | `src/main/gitlab/projects/gitlab-project-ref-resolution.ts`, `merge-requests/merge-request-list.ts`, `work-items/work-item-queries.ts` | `glabHostnameArgs` passed `--hostname` only for SSH repos, so local repos hit the default host. The MR list and work-item queries each built host args their own way. | `glabHostnameArgs(projectRef, connectionId)` is used everywhere, and hosts with a port are routed through `GITLAB_HOST`. | `gitlab-project-ref-resolution.test.ts` |
| 14 (C30) | `src/main/git/remotes/hosted-remote-url.ts` | `encodeURIComponent(branch)` encoded the `/` in branch names, which broke file URLs. | `encodeRemotePath(branch)` encodes each segment. | `hosted-remote-url.test.ts` |

### 1.6 Browser

| # | File | Bug | Fix | Test |
|---|---|---|---|---|
| 15 | `src/main/browser/cookies/sources/browser-cookie-firefox-import.ts` | `DatabaseSync` was not closed before the temp dir was removed, and a missing `moz_cookies` table or a corrupt DB threw. | Close the DB in `finally` and return a structured failure. Most sync fs calls became async: the baselines drop `main-blocking-sqlite` from 5 to 1 and `main-sync-fs` from 8 to 4. | `browser-cookie-firefox-import.test.ts` |
| 16 | `src/main/browser/network/tunnels/browser-network-tunnel-destination-policy.ts` | Scoped (`fe80::1%eth0`) and bracketed IPv6 loopback targets bypassed the block on reserved Orca ports. | Brackets and the zone ID are normalised before the loopback/self check. | `browser-network-tunnel-destination-policy.test.ts` |

### 1.7 Fork bots, assistant, computer use (fork-only code)

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 17 | `src/main/claude/child-process/claude-agent-sdk-process-spawn.ts`, `src/main/claude/relay/claude-relay-kept-mode.ts`, `claude-kept-agent-connection.ts`, `src/main/claude/structured/startup/claude-structured-session-publication.ts`, `src/main/fork-bots/fork-memory-fence.ts`, `fork-memory-fence-refresh.ts` | After an app restart, a kept Claude session reattached with a stale bot file fence. Read-only launch inspections could also overwrite a live session's fence. | The keep note gets a `fence=<key>` word (`FENCE_NOTE`). `claudeRelayKeepFor(args, toolsKey, fenceKey)` uses `forkClaudeFenceKey(plannedForkClaudeFence(options)?.deny ?? [])`. `claudeKeptFenceMatches(child, currentKey)` gives `keptClaudeAgentRelay(...)?.fenceMatches` (function; the field is declared in `claude-kept-agent-connection.ts`). Publication calls `recordForkLaunchedFence(sessionId, options, fenceMatches)`. The refresh compares only if `launched.deny !== null`. On CLIs without `applyFlagSettings` it fails closed with `FORK_FENCE_STALE`. | `src/main/fork-bots/fork-memory-fence-refresh.test.ts` |
| 18 | `src/main/fork-bots/fork-session-bot.ts` | Sub-workers dispatched by a bot worker that had been model-switched or rewound were not attributed to the originating bot. | `createForkSessionBotResolver` walks each creator through `originOf(id)`, the continued-from chain, and uses `homeBot(creator) ?? homeBot(next)`. | `fork-session-bot.test.ts` |
| 19 | `src/main/fork-assistant/assistant-provider-tools.ts` | Isolation of Claude servers, Chrome tools and Codex apps/plugins/MCP applied only to the assistant's own chats, not its worker chats. | New `isAssistantSessionWithTools` (`forkBotOfSession` plus `recordedAssistantChatKind`) replaces `isAssistantChatWithTools`. `38676a950de` later changes this file again. | `assistant-provider-tools.test.ts` |
| 20 | `src/main/fork-assistant/assistant-read-guard.ts` | `files.readDocPreviewChunk`, `files.listMarkdownDocuments` and `files.browseServerDir` aimed at the assistant's home were not guarded. | Added to the read map: `workspace` for the first two, and a new `server-path` kind for `browseServerDir`, checked by `browseTargetInsideHome`. Superseded in structure by `38676a950de` (catalog moved out). | `assistant-read-guard.test.ts` |
| 21 | `src/main/fork-assistant/assistant-tool-hold.ts` | The ask-first hold missed nested meta-tool actions, sibling tool keys, non-root `code` fields and JSON-RPC batch arrays. | Rewritten scan that recurses into nested structures. A batch is held if any element is ask-first, and read-only batches pass. | `assistant-tool-hold.test.ts` |
| 22 | `src/main/fork-bots/fork-bot-home-files.ts` | Non-owner bots could use `files.browseServerDir` on another bot's home. | `browseTargetInsideHome` blocks it. Owner, own bot and non-bot folders stay open. | `fork-bot-home-files.test.ts` |
| 23 | `src/main/fork-computer/orca-window-guard.ts` | `launchApp` with an alias, path or `.app/Contents` spelling of Orca got through, as did a launch that resolved to Orca. | `isOrcaIdentifier` normalises names, paths and `.exe/.app/.desktop` stems (`ORCA_EXECUTABLE_NAMES = {'orca','orca-ide'}`). The guard refuses the launch, and also checks `isOrcaApp(launched.app)` after launching. | `orca-window-guard.test.ts` |
| 24 | `src/shared/fork-bots/fork-gated-methods.ts` | Owner-only chat actions could be relayed for an unmarked phone. | `bots.fork.switchChatModel`, `bots.fork.handoffChat`, `bots.fork.finishChat`, `bots.fork.unarchiveChat` were added to `FORK_GATED_RPC_METHODS`. | `fork-gated-methods.test.ts` |
| 25 | `src/renderer/src/components/fork-bots/fork-chat-nl-dispatch.ts`, `ForkHandoffBotDialog.tsx` | After a remote NL handoff, the renderer opened a local bot whose id collided with the remote one. The handoff dialog listed local bots for a remote target. | Uses `readHostBots(botHostIdOfTarget(target))` / `useHostBots(targetHostId)`. The assistant tag and the assistant-first ordering apply only to a local target. | `fork-chat-nl-dispatch.test.ts` (no dialog test) |
| 26 | `src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeContextMenuPopup.tsx`, `WorktreeAgentRowChatMenu.tsx` | The Finalize-chat menu item always targeted `{ kind: 'local' }`, even for remote chats. | `agentRowChatTarget` is exported and used for the target, and the item is hidden when there is no target. | None |
| 27 | `src/renderer/src/components/native-chat/pane/routing/NativeChatSurfaceHost.tsx` | Structured native chat tabs were not wrapped in `ForkBesideChatFrame`, unlike the other chat surfaces. Reason not recorded. | Wrap `NativeChatView` in `<ForkBesideChatFrame chatSessionId isVisible>`. | None |

### 1.8 Daemon, terminal host handover

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 28 | `src/main/daemon/launch/rust-daemon-handover.ts` | `tryLiveHandoverToRustDaemon` exported sessions while live provider relays existed. It could also kill the staged child after sessions were exported. | Abort before `exportSessions` if relays exist, or if one starts while the staged daemon boots, and clean up the child. Never kill the staged child once export has happened. | `rust-daemon-handover.test.ts` |
| 29 | `src/main/daemon/server/daemon-server.ts`, `daemon-server-lifecycle.ts`, `daemon-shutdown-requests.ts` | A shutdown RPC with `killSessions: false` still disposed the host and the relays. | `disposeResources({ disposeSessions })`. The dispose logic moved to `disposeDaemonHostAndRelays`. A signal-driven `server.shutdown()` still disposes. | `src/main/daemon/server/testing/daemon-shutdown-kill-sessions.test.ts` |
| 30 | `src/main/daemon/terminal-host/terminal-host-session-handover.ts` | `exportTerminalHostSessions` crashed on EPIPE on `helper.stdin`, and left producers paused if preparation failed partway. | Handle stdin errors, keep stderr, and resume paused producers on failure. The win32 rejection and the manifest contract are unchanged. | `terminal-host-session-handover.test.ts` |

### 1.9 Ephemeral VM, SSH, WSL, startup, updater

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 31 | `src/main/ephemeral-vm/runtime-ssh.ts`, `workspace-resume.ts` | A transient SSH connect failure on wake removed an existing runtime-owned SSH target and wedged lost-contact recovery. A failed resume left the runtime status wrong. | Check `existed = store.getTarget(getRuntimeOwnedSshTargetId(runtimeId)) !== undefined` and roll back only targets this call created. Restore status on `lostContact` failure. When `sshHeld`, refresh without dialling. | `workspace-resume.test.ts` |
| 32 | `src/main/ssh/config/ssh-g-config-resolution.ts` | `siteConfigMayRestrictHostKeys` missed `Include=` / `Include =` drop-ins. | `INCLUDE_DIRECTIVE = /^\s*include(?:\s*=\s*\|\s+)(.+?)\s*$/i`. Unsupported globs, tokens and unterminated quotes fail closed. | `ssh-g-config-resolution.test.ts` |
| 33 | `src/main/wsl/orcad/wsl-orcad-connect-stop-fence.ts`, `wsl-orcad-host-transport.ts` | The stop fence did not cover transports derived through `withCommandFence`, nested exec calls during upload, or the `execWithClosedStdin` fallback spawn. | `fenceTransportOnStop` wraps the derived and nested methods. | `wsl-orcad-connect-stop-fence.test.ts` |
| 34 | `src/main/startup/shell-environment/login-shell-environment.ts` | A synchronous throw from the primary `spawnProcess`, such as Store pwsh EPERM, skipped the secondary-shell fallback. | Catch synchronous throws and fall back. | `login-shell-environment.test.ts` |
| 35 | `src/main/updater/mac-install/shipit-leftover-recovery.ts` | `prepareShipItStaging`'s `install.lock` was not mutually exclusive: two processes could both enter `recoverUnderLock`, and release could unlink another process's lock. | Atomic lock publish (`tryLinkAtomicFile`) with a pid+token record (`parseLockRecord`, `readLockSnapshot`), stale dead-PID reclaim (`tryReclaimStaleLock`), and token-checked release. | `shipit-leftover-recovery.test.ts` |

### 1.10 Filesystem and worktree paths

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 36 | `src/main/filesystem/atomic-file-publication.ts`, new `guarded-file-publication-io.ts` | A failed attempt could touch a concurrent writer's held file. Transient Windows deletion failures after publish created spurious `.orca-kept-*` files or returned false. | Helpers were extracted (`getGuardedOperationHeldPath`, `createGuardedTempPath`, `keptCandidatePath`, `KEPT_NAME_ATTEMPTS`, `canRepairWindowsDirAcl`). The held-file removal is retried. The sync-fs baseline drops from 13 to 11. | `atomic-file-publication.test.ts` |
| 37 | `src/main/filesystem/merged-directory-link.ts` | `mergeDirectoryIntoLink` treated files as hard-link duplicates when `ino === 0n`, which some filesystems report, or when the destination was not a regular file, and unlinked distinct files. | Dedupe only regular files with a nonzero, matching `dev`/`ino`. | `merged-directory-link.test.ts` |
| 38 | `src/main/ipc/filesystem/mutations/filesystem-mutations.ts` | `fs:copy` followed a symlink source that pointed outside the allowed roots, and copied to a dangling symlink destination. | Resolve and contain both ends. `COPYFILE_EXCL` is kept. | `filesystem-copy-containment.test.ts` |
| 39 | `src/main/providers/filesystem/local-provider.ts` | Same defect as #38 in `createLocalFilesystemProvider`. | Same containment. | `local-provider-copy-containment.test.ts` |
| 40 | `src/main/ipc/worktrees/linked-paths/worktree-symlinks.ts`, new `worktree-ancestor-containment.ts` | Linking, writing and unlinking went through symlinked ancestor directories inside the worktree. | Ancestor containment walk (`iterateContainedWorktreePaths`). Symlinked prefixes above `worktreePath` are allowed, and a refused write is not charged to the copy budget. `dc330817650` later moves the core check into git. | `worktree-symlinks.test.ts` |

### 1.11 Auth, diagnostics, profiles, persistence, plugins, ports

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 41 | `src/main/host-oauth/host-oauth-refresh.ts` | A forced refresh that joined an in-flight non-forced check on a non-due grant did not refresh. | Forced callers run one forced refresh after the check settles, and share an in-flight due request. | `host-oauth-refresh.test.ts` |
| 42 | `src/main/ipc/diagnostics.ts` | The diagnostic preview could be written through a squatted symlink in a shared preview dir. `shell.openPath` could follow a swapped-in symlink. | Per-UID preview dir; a dir with permissive mode or a foreign owner is rejected. `isSafeOwnedPreviewFile` is checked before opening. Bundle IDs are validated (`DIAGNOSTIC_ID_PATTERN`). The helpers are async: the blocking-helper baseline drops from 22 to 5 and the sync-fs entry from 4 to 0. | `src/main/ipc/diagnostics-preview-directory.test.ts` |
| 43 | `src/main/orca-profiles/cloud-auth/loopback-callback.ts` | `serveLoopbackCallback` hung, leaving the HTTP server open, when the browser tab closed before `finish()` or `answer()`. | Resolve and close on early close, and flush the two-part outcome page before closing. | `loopback-callback.test.ts` |
| 44 | `src/main/orca-profiles/project-transfer/profile-project-transfer-payload.ts` | Project transfer dropped or mis-keyed `workspaceLineageByChildKey`. | Kept on a move. Repo worktree keys are rekeyed on a copy, and non-repo keys are left alone. | `profile-project-transfer-workspace-lineage.test.ts` |
| 45 | `src/main/persistence/loading-store/profile-writing/primary-state-write-worker.ts` | The `automationRuns` patch fallback skipped the full-replacement retry if a concurrent edit advanced `writeGeneration`. | Retry once unless `runtime.fatalMutationError` (rethrow) or `runtime.writesFrozen`. | `primary-state-write-worker-fallback.test.ts` |
| 46 | `src/main/persistence/profile-state/profile-state-worker-authority.ts` | `assertWritable` threw during idle-stop and indeterminate-failure retirement windows. | `if (this.writer && !this.stopping)`. | `profile-state-writer-worker.test.ts` (extended) |
| 47 | `src/main/plugins/installation/plugin-staged-install.ts`, `plugin-install-staging.ts` | A local plugin folder that changed after staging was still published, and an update overwrote CURRENT and the rollback history. | `expectedContentHash` is checked, and a mismatch returns "the plugin folder changed while it was being installed; run again". | `plugin-staged-install.test.ts` |
| 48 | `src/main/plugins/storage/plugin-storage-store.ts` | `PluginKvStore` get returned `Object.prototype` members for keys like `constructor`. | `Object.hasOwn(data, key)`. | `plugin-storage-store.test.ts` |
| 49 | `src/main/ports/workspace-labels/localhost-worktree-label-proxy.ts` | A leading `//` path was parsed as absolute-form and threw `ERR_INVALID_URL`. | Paths are kept as given. A malformed absolute form gets 400 on HTTP and a socket close on Upgrade. | `localhost-worktree-label-proxy.test.ts` |

### 1.12 Runtime RPC and mobile relay (desktop side)

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 50 | `src/main/runtime/mobile-cloud-relay/origin-lifecycle/relay-origin-pool.ts` | `closeNow()` left drain retry timers pending. | Clear them. | `relay-origin-pool.test.ts` |
| 51 | `src/main/runtime/mobile-desktop-relay/relayed-phone-frames.ts`, new `relayed-phone-identity-rewrite.ts` | Relayed phone frames rewrote too broadly, which risked leaking host tokens into arbitrary params, and missed `terminal.unsubscribe`'s `subscriptionId`. | `rewriteRelayedClientIdentityParams` rewrites only the client identity fields and `terminal.unsubscribe.subscriptionId`, and strips envelope fields. | `relayed-phone-frames.test.ts` |
| 52 | `src/main/runtime/client/runtime-subscription-registry.ts`, `src/main/runtime/runtime-service-command-surface.ts`, `src/main/runtime/rpc/methods/{accounts/accounts,browser/browser-screencast,files/files,notifications/notifications,orca-account}.ts` | Any connection could unsubscribe another connection's subscription, or one of a different type. | `cleanupSubscriptionIfOwnedByConnection` / `cleanupAndWaitIfOwnedByConnection` with `canCleanupForConnection` require an exact connection match. Each unsubscribe handler also checks its own prefix (for example `accounts-${connectionId ?? 'inproc'}-`). | `src/main/runtime/rpc/methods/unsubscribe-ownership.test.ts` |
| 53 | `src/main/runtime/rpc/server/runtime-rpc-request-admission.ts`, `runtime-rpc-websocket-dispatch.ts`, `runtime-rpc-lifecycle.ts` | A JSON `null` or non-object frame threw `TypeError`, and `onText` rejections became unhandled. | Return `bad_request`, and catch in `RuntimeRpcLifecycle`. | `runtime-rpc-null-frame.test.ts` |
| 54 | `src/main/runtime/rpc/server/runtime-rpc-mobile-method-routing.ts` | `rpc.readStagedReply` for paired servers was handled locally rather than routed to `MobileDesktopRelay`. | Add `RUNTIME_RPC_READ_STAGED_REPLY_METHOD` to the routed set. Pairs with #5. | `runtime-rpc-staged-replies.test.ts` (extended) |

### 1.13 Renderer source control, status bar, terminal input

| # | File(s) | Bug | Fix | Test |
|---|---|---|---|---|
| 55 | `src/renderer/src/components/right-sidebar/source-control/commit/use-bulk-actions.ts`, `use-discard-confirmation.ts`, new `bulk-execution-state.ts`, `listing/use-file-listing.ts`, `panel/use-panel-model.ts`, `review/create-pr-intent-run-snapshot.ts`, `review/use-create-pr-intent-flows.ts`, `review/use-create-pr-intent-run.ts` | A single `isExecutingBulk` boolean plus `clearSelection` was shared across worktrees. A stale RPC from worktree A cleared B's selection or unlocked B. | Per-scope counters (`bulkExecutionScopeKey`, `incrementBulkExecution`, `decrementBulkExecution`, `isWorktreeExecutingBulk`, `useBulkExecutionState`) and leases. `beginBulkExecution(worktreeId, target, worktreePath)` returns a `BulkExecutionLease` with `finish()`. It replaces `setIsExecutingBulk` everywhere. | `use-bulk-actions.test.tsx` |
| 56 | `src/renderer/src/components/status-bar/composition/status-bar-provider-visibility.ts` | `isUsageEmptyState` called `isProviderSnapshotPending(null)` when an older remote host sent `null` for optional providers (`zcode`, `muse`, `dsh`). | Add `!== null` guards. | `status-bar-provider-visibility.test.ts` |
| 57 | `src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-shell.ts`, `terminal-drop-handler.ts`, `terminal-native-file-drop.ts`, `src/shared/terminal/input/image-path-paste.ts` | Drops on Windows always quoted for PowerShell, even into cmd.exe or Git Bash panes. | `resolveTerminalDropTargetShell` takes `windowsShell` (session `shellOverride` ?? tab `shellOverride` ?? `settings.terminalWindowsShell`) and `gitBashAvailable` (`readLocalGitBashAvailability`). It resolves the shell family through `resolveAvailableWindowsTerminalShell` / `resolveWindowsShellStartupFamily`. `TerminalTargetShell = ShellPathTarget`. Raw image paste also rejects typographic quotes (U+2018-U+201E) and a leading `@` on non-POSIX shells. | `terminal-drop-shell.test.ts`, `shell-path-quoting.test.ts` |
| 58 | `src/shared/shell/launch/shell-path-quoting.ts` | `shellEscapePath` for Windows did not neutralise PowerShell `$()`, variables, backticks, quotes or newlines. | Windows-target escaping is rewritten. Plain paths and POSIX single-quoting are unchanged. | `src/shared/shell/launch/shell-path-quoting.test.ts` |
| 59 | `src/shared/shell/command-resolution/posix-command-path-lookup.ts` | `buildPosixCommandPathLookupScript` relied on unquoted word splitting of `_orca_win_mounts`, which zsh does not do by default. | Iterate the mounts line by line, skip multi-line values, reject directories, and honour an empty PATH component. | `posix-command-path-lookup.test.ts` |

**How (replay)**: Apply this as one patch (`git show 408e92013ad`). It needs the fork features it patches to be present: fork bots and assistant (#17-#27), AI vault (#7-#8), ephemeral VM (#31), WSL orcad (#33), plugins (#47-#48) and the mobile relay (#4-#5, #50-#54). The ratchet baselines must change in the same commit: `config/main-blocking-helper-baseline.txt` (diagnostics 22→5; `register-core-handlers.ts` 6→5; the `lazy-account-and-diagnostic-ipc-handlers.ts` line removed), `config/main-blocking-sqlite-baseline.txt` (Firefox import 5→1) and `config/main-sync-fs-baseline.txt` (Firefox 8→4, atomic publication 13→11, diagnostics line removed).

**Tests**: as listed per row. Rust: `cargo test` in `native/orca-terminal-host`. Cloud: the relay and relay-ingress vitest suites.

**Commits**: `408e92013ad`. `.gitleaksignore` follow-up `50ddd4a950e` (another area).

**Removals / upstream behaviour altered**: Stock behaviour changed on purpose in these places:
- Gitea, Azure DevOps and (with section 2) Bitbucket no longer send env tokens to arbitrary remotes.
- GitLab MR lists now always use `glabHostnameArgs`.
- The daemon's `killSessions: false` shutdown keeps sessions.
- Windows file drops pick the shell family.
- `setIsExecutingBulk` is removed in favour of leases.
- `isAssistantChatWithTools` is no longer the default for `withTools`.

**Gotchas**:
- Upstream often edits the source-control bulk hooks, `shell-path-quoting.ts`, the runtime RPC server files and the forge clients. Expect conflicts there.
- The gitleaks entries are bound to the full SHA.
- The audit's own 1-54 numbering is unrecoverable; see the derived-table caveat above.

---

## 2. Forge credentials only to allowed API base URLs, R7a-R7c (`976f0d47c9d`)

**What**: Bitbucket withholds auth headers and reports `invalidBaseUrl` when the effective API base URL is not https. Azure DevOps treats an unparseable configured base URL as unauthenticated. The Gitea sign-in copy asks for both `ORCA_GITEA_TOKEN` and `ORCA_GITEA_API_BASE_URL`.

**Why**: Commit message. It is a security-review item (R7a/b/c) that extends C25/C26 to Bitbucket and closes the case where a configured base URL fails to parse.

**How**:
- `src/main/bitbucket/bitbucket-auth-config.ts` gains `effectiveBitbucketBaseUrl`, `hasAllowedBaseUrl` and `hasAllowedEffectiveBaseUrl`.
- These are used in `client.ts`, `credential-connection.ts`, `pull-request-creation.ts`, `resolve-auth.ts` and `user-request.ts`.
- `src/shared/bitbucket/bitbucket-credentials.ts` and `src/renderer/src/lib/source-control/remote/bitbucket-connect-error-copy.ts` add the `invalidBaseUrl` case.
- Azure: `azure-devops-api-request.ts`, `client.ts` and `pull-request-creation.ts`.
- Gitea: `pull-request-creation.ts`, and `src/main/source-control/hosted-review-creation-provider.ts`.
- Renderer: `token-source-control-integration-cards.tsx` uses one `Trans` string, and `hosted-review-sign-in-copy.ts` is updated.
- i18n: `en.json` changes and `en-runtime-required.json` gains one key. The split fragments are removed from de, es, fr, ja, ko, pt, ru, tr, zh-Hant and zh, and from `config/scripts/locale-catalog/locale-ko-key-overrides.json`.

**Tests**: `src/main/bitbucket/bitbucket-base-url-security.test.ts`, `azure-devops-api-request.test.ts`, `azure-devops/client.test.ts`, `gitea/pull-request-creation.test.ts`, `hosted-review-sign-in-copy.test.ts`.

Per-commit note: `976f0d47c9d` Bitbucket now withholds credentials from a non-https base URL, Azure DevOps treats an unparseable base URL as unauthenticated, and the Gitea sign-in copy names both variables.

**Commits**: `976f0d47c9d` (builds on `408e92013ad` rows 9 and 11).

**Removals / upstream behaviour altered**: Bitbucket over a non-https base URL is now unauthenticated. The old split locale strings are removed.

**Gotchas**: The locale removals must stay consistent across all 11 locales, or the locale catalog check fails.

## 3. Browser file transfers staged only in owned, non-symlink dirs (`9b159ad661e`)

**What**: Browser upload and download staging, and the desktop bridge's host files, live under a per-user owned temp root. Each level is created or verified without following symlinks before bytes are written, read or removed. Startup sweeps are async and are skipped when the chain is unsafe.

**Why**: Commit message. It closes a symlink/TOCTOU squat in shared temp dirs.

**How**:
- `src/main/filesystem/owned-temp-staging-root.ts` adds `ensureOwnedTempStagingRoot`, `isSafeOwnedDirectoryPath`, `verifyOwnedDirectoryChain`, `ensureOwnedDirectoryChain`, `removeOwnedDirectoryChild`, `resolveOwnedStagingChain` and `OwnedDirectorySweepResult`.
- These are used by `browser-client-download-relay.ts`, `browser-client-upload-staging.ts`, `paired-runtime-browser-client-host-runtime.ts`, `desktop-browser-bridge-host-files.ts` and `src/main/ipc/browser/desktop-browser-bridge-wiring.ts`.
- `config/main-sync-fs-baseline.txt` is adjusted.

**Tests**: `desktop-browser-bridge-host-files.test.ts`.

Per-commit note: `9b159ad661e` browser upload, download and bridge host-file staging moved under a per-user owned temp root verified level by level without following symlinks.

**Commits**: `9b159ad661e`.

**Removals / upstream behaviour altered**: Staging paths move under the owned root, and the sync startup sweeps become async.

**Gotchas**: The baseline must change in the same commit.

## 4. Canonical bot-home containment for assistant read guards (`38676a950de`)

**What**: Path checks for whether a path is inside a bot home now handle Windows extended prefixes (`\\?\`), `file://` and loopback spellings, and paths named by relative or terminal fields.

**Why**: Commit message. It hardens rows 20 and 22 of section 1 against alternate path spellings.

**How**:
- New `src/main/fork-bots/bot-home-path-containment.ts` holds `stripWindowsExtendedPrefix`, `lexicalPathVariants`, `resolveServerBrowseTarget`, `browseTargetInsideHome`, `resolveCandidateAgainstBase`, `localPathInsideHomeLexical`, `canonicalizePath` and `pathVariantsAsync`.
- The read catalog (`BotDataRead`, `BOT_DATA_READS`, `READ_REVIEWED_NAMESPACES`, `NO_BOT_DATA_READS`) moves out of `assistant-read-guard.ts` into new `src/main/fork-assistant/assistant-read-catalog.ts`.
- `fork-bot-home-files.ts` uses the shared helpers.
- `assistant-chat-inbox.ts` now uses the provider-tools test of whether a session is the assistant's (one line changes in `assistant-provider-tools.ts`).

**Tests**: `assistant-chat-inbox.test.ts`, `assistant-read-guard.test.ts`, `fork-bot-home-files.test.ts`.

Per-commit note: `38676a950de` adds `bot-home-path-containment.ts` with canonical path variants and moves the assistant read catalog into `assistant-read-catalog.ts` so home checks resist alternate spellings.

**Commits**: `38676a950de` (restructures what `408e92013ad` added).

**Removals / upstream behaviour altered**: None. This is fork code.

**Gotchas**: Apply after section 1.

## 5. AI vault search writer closes on failed open and retirement (`ddebda54d5f`)

**What**: A store that fails schema setup closes its database, and the worker closes the writer when its port closes.

**Why**: Commit message. It is the writer-side twin of section 1 row 7.

**How**: New `src/main/ai-vault-search/worker/session-search-worker-writer.ts` (`SessionSearchWorkerWriter`, `replaceSessionSearchWorkerWriter`, `closeSessionSearchWorkerWriter`, `readSessionSearchWorkerRows`). `session-search-worker-entry.ts` and `storage/session-search-store.ts` are refactored to use it.

**Tests**: `session-search-worker-writer-open.test.ts`.

**Commits**: `ddebda54d5f`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: It touches the same entry file as row 7. Apply after `408e92013ad`.

## 6. Quoted cmd resume lines (`27c4c939410`)

**What**: AI vault resume commands for cmd use cmd-builtin quoting for `cd` and `set`, and line breaks are stripped. A persisted command that the plain `cmd /s /c` wrapper cannot carry safely is launched through PowerShell `ProcessStartInfo` instead.

**Why**: Commit message: "so cmd cannot reparse them". It prevents command injection through stored session fields.

**How**: `src/shared/ai-vault/resume/ai-vault-resume-command.ts` (`buildAiVaultResumeCommand`, `buildAiVaultResumeShellCommand`). New `buildWindowsCmdDelayedLaunchCommand(innerCommand)` in `src/shared/shell/launch/windows-cmd-runner-delayed-launch.ts` emits `powershell.exe -NoProfile -NonInteractive -EncodedCommand ...`, which runs `$env:ComSpec /d /s /c "<cmd>"` and exits with its exit code.

**Tests**: `src/shared/ai-vault/resume/ai-vault-resume-command.test.ts`, `session-scanner-kiro-v3.test.ts` (expectation updated).

Per-commit note: `27c4c939410` quotes `cd` and `set` with cmd-builtin rules in AI vault resume lines and routes unsafe persisted commands through an encoded PowerShell launcher.

**Commits**: `27c4c939410`.

**Removals / upstream behaviour altered**: Resume lines targeting cmd change their shape.

**Gotchas**: None recorded.

## 7. Agent-hook URL validation (`621b07f107f`)

**What**: The agent-hook HTTP server rejects request targets that are not origin-form with 400, and never leaves a request hanging.

**Why**: Subject line only. There is no body.

**How**: `src/main/agent-hooks/server/server-transport-rules.ts` adds `parseHookRequestPathname` and `endHookResponse`. In `server-lifecycle.ts`, a null pathname returns 400, 204 replies use `endHookResponse`, and `handleRequest(req, res).catch(() => endHookResponse(res, 500))` replaces the bare `new URL(req.url, 'http://127.0.0.1')`.

**Tests**: `src/main/agent-hooks/server/server-lifecycle.test.ts`.

Per-commit note: `621b07f107f` adds `parseHookRequestPathname` and `endHookResponse` so the agent-hook server answers 400 for non-origin-form targets and 500 when a handler throws.

**Commits**: `621b07f107f`.

**Removals / upstream behaviour altered**: Stock code parsed any `req.url` and could throw.

**Gotchas**: `server-lifecycle.ts` is upstream code and a conflict hot spot.

## 8. Git symlink detection under symlinked ancestors (`dc330817650`)

**What**: Symlink detection ignores symlinks reached through a symlinked worktree ancestor. Every ancestor below the worktree must exist, be a real directory, and resolve inside the canonical worktree root.

**Why**: Commit message.

**How**: `src/main/git/worktrees/content-paths/worktree-symlink-detection.ts` adds `resolveCanonicalWorktreeRoot` and `hasSafeWorktreeAncestors`, used by `findExistingWorktreeSymlinkPaths`. `src/main/ipc/worktrees/linked-paths/worktree-ancestor-containment.ts`, added by section 1 row 40, now re-exports them.

**Tests**: `worktree-symlink-detection.test.ts`.

Per-commit note: `dc330817650` moves ancestor checks into `worktree-symlink-detection.ts` as `hasSafeWorktreeAncestors`, so symlinks reached through a symlinked worktree ancestor are ignored.

**Commits**: `dc330817650` (moves logic added by `408e92013ad`).

**Removals / upstream behaviour altered**: Detection results change for symlinked ancestors.

**Gotchas**: Apply after `408e92013ad`.

## 9. Remote-runtime recipe pipe errors (`cb914667971`)

**What**: VM recipe commands that exit quickly no longer crash the runner with EPIPE, ECONNRESET or EOF stream errors.

**Why**: Code comment: "fast-exiting recipes ignore stdin and emit EPIPE/ECONNRESET/EOF on the pipe."

**How**: `runRecipeCommand` in `src/shared/remote-runtime/ephemeral-vm-recipes/ephemeral-vm-recipe-process.ts` attaches no-op `error` listeners to `child.stdin`, `stdout` and `stderr`.

**Tests**: `ephemeral-vm-recipe-process.test.ts`.

Per-commit note: `cb914667971` attaches no-op error listeners to the recipe child process pipes in `runRecipeCommand`, so fast-exiting VM recipes no longer crash the runner.

**Commits**: `cb914667971`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: None.

---

## Coverage

9 of 9 commits referenced (checked by script against the Appendix A rows for this section; each described in a prose clause per `check-prose-coverage.py`).

## Unverified

- The mapping from the 59 derived rows to the auditor's 54 items, and the severity of each item. The audit report is not in the repo and no PR records it.
- Rows 26 and 27 have no tests. Row 27's reason is not recorded.
- Rows 1-59 were described from the diff, the test titles and the identifiers I read. I did not open every rewritten function body in full. That applies to the internals of rows 21 (`assistant-tool-hold.ts`), 35 (shipit lock), 36 (atomic publication) and 42 (diagnostics). The named identifiers in those rows were seen in the diff.
- I did not check whether each new test passes at `main`.
