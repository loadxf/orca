# Removals and upstream behaviour we changed or disabled

Collected mechanically from the "Removals / upstream behaviour altered" part of every feature in sections 01-15. "None" entries are omitted. Follow the link for the full feature write-up.

## [01: Fork foundation (fork catalog, commit-id check, fork store)](01-foundation-fork-store.md)

- **F01: Fork-owned English catalog**: Main-process English resources were `{}` and are now the fork catalog. Upstream English copy is unchanged.

- **F03: Fork-owned data store per profile**: A profile transfer now does extra async work before it returns or relaunches. Upstream's transfer result is unchanged.

- **Fork store: retry, quit flush and assistant record pruning**: Upstream's shutdown flush list gains one entry. No upstream entry changed.

## [02. Bots sidebar and chats](02-bots-sidebar-chats.md)

- **1. A chat stays working while its agents run [B01]**: The upstream Agents-list verdict and the clear actions now consider descendants, not only the chat's own pane.

- **5. Remove the upstream hand-off entry points [B05, B06]**: Upstream "Hand to bot…" and "Hand off to agent" are no longer reachable. Their code and catalog keys remain in place.

- **6. One-line bot rows with a guide line [B07]**: Upstream's two-line bot row is gone, except for the host line.

- **7. Every chat listed, newest first, capped with "Show older" [B08]**: Upstream's "only chats with an open tab" filter was removed.

- **8. Bots folded by default [B09]**: The default fold state of bots changes.

- **9. Unread clarity: bold, counts, done dot [B10, B11, B12, B13]**: Upstream bolded the open chat and kept "done" green after it was read.

- **10. The Home chat is an ordinary chat [B17]**: The upstream "Home" name, the Home pin and the house glyph are removed. `releaseReplacedHomes` is renamed and broadened.

- **11. Clicking a bot opens a new chat [B18]**: Upstream opened the bot's page (its Home) without starting a chat.

- **11. Clicking a bot opens a new chat [B18]**: Upstream's collapsed preview, command palette and group member menu opened the bot's Home tab (`openBotHomeTab`); they now start a new chat. The fork's own A10 click behaviour for the assistant is removed. `activeTabOf` is deleted.

- **12. Requests from other bots open a new chat; "New Home Chat" removed [B19]**: The upstream default (no `--chat` goes to Home) changed for bot-to-bot handoffs and questions. The upstream "New Home Chat" menu item was removed.

## [03. Bot callers, project settings, hierarchy and handovers](03-bots-callers-projects-handover.md)

- **3. Gated commands and the fork caller [B16]**: Agents can no longer call the gated upstream methods (`bots.chats`, `bots.chatTree`, memory edits) without a token.

- **8. Join approval card [B26]**: Upstream `NativeChatOfferActions` gains the `OFFER_REFUSAL_SHOWN` outcome.

- **9. Hierarchy: leader, reports-to, briefing per turn [B27, B28]**: Upstream's per-turn context now carries a fork note.

- **10. Handovers stay in the project, with limits [B29, B30]**: - Upstream bot requests gain refusals.
  - Upstream `orca agent send` is restricted for non-owner callers that target a bot's chat.

- **11. Project room [B31]**: Upstream group edits (roster, reply mode, delete) are refused for project rooms.

- **12. Room mention budget [B32]**: Upstream room mentions were unbounded; they are now capped.

## [04. Bots: agent config, memory sharing and fencing](04-bots-agent-config-memory-fencing.md)

- **2. Per-skill switches and agent skills [B34, B35]**: Upstream linked every skill of a linked project; now switched-off skills are excluded.

- **3. Plugin switches: Claude per plugin, Codex all-or-nothing; agents inherit [B36, B37, B38]**: The keep note format of upstream's relay (`claudeRelayKeepFor`) gains a fourth word, and upstream's outgrown check (`claudeKeptLaunchOutgrown`) gains a reason to start a fresh agent. Kept agents with no bot overlay behave as before (`'none'` matches a legacy note).

- **4. Memory writes: a bot writes only its own memory [B39]**: Upstream let any caller edit any bot's memory; now refused unless owner or own bot.

- **5. Reads follow sharing rules [B40]**: Raw transcript reads (`nativeChat.readSession`, `nativeChat.subscribe`) and all-history search refused to agents; upstream allowed them to any caller.

- **7. Claude file fence and its live refresh [B41]**: Claude sessions for bots now carry extra deny rules; upstream had none.

- **8. Bot-home fence for Orca's file, launch and terminal commands [B40, unlabelled fixes]**: Upstream file and start commands had no bot-home checks.

- **9. Restricted bots start only fenceable agents; their chats stay on Claude [B42, unlabelled fixes]**: Some upstream start paths now refuse for restricted bots.

- **11. "Continue with another model" [B48, B49]**: Hand off replaced by this action at the usage-limit notice; upstream `bot-chat-session.ts` replaced a bot's Chat when its agent differed, now kept.

- **13. Streaming calls pass the central guards**: Upstream's unguarded streaming context replaced.

## [05. Pairing owner-confirmation and the assistant core (Willy)](05-pairing-and-assistant-core.md)

- **1. Pairing link needs a click in the window (A01)**: Upstream made pairing offers from any local caller without a prompt. Now that needs a click on window hosts.

- **2. A phone a paired computer added is listed as its own named row (A02)**: Device rows gain a note; nothing removed.

- **3. Only the window and a device marked as yours count as the owner (A03)**: Upstream's owner check (`!isAgentRpcCaller`) is replaced on window hosts. Every paired desktop and unmarked phone loses owner powers there until marked.

- **4. The computer-use helper refuses Orca's own window (A04)**: The helper can no longer target Orca.

- **7. The assistant can't be deleted; only the owner changes its settings (A07)**: The Delete button moved out of `BotSettingsRoot.tsx` into `BotSettingsDeleteButton.tsx`.

- **8. The assistant's home is closed; no bot reads it (A08)**: Reads of the assistant's memory/chats by any non-owner bot or agent now fail regardless of sharing settings.

- **9. Each assistant chat is `yours` or `outside` from the start (A09)**: `startBotSession` gains a parameter; non-assistant bots are unaffected.

- **10. Sidebar: first in the Bots list; its ongoing chat first under it (A10)**: Sort order changes for one row and its ongoing chat. No click behaviour differs from other bots on `main`.

- **12. Not a coding agent; the caller token on every call (A12 and the token refactor)**: The hand-kept token-param list in `fork-gated-methods.ts` is gone. The CLI envelope grows a field.

- **13. Connector conversations go to an outside chat (A13)**: For the assistant only, the chosen chat is replaced.

- **14. Someone else's event runs in a new outside chat (A14)**: For the assistant, a schedule's chosen chat is ignored for non-owner events.

- **15. Only the owner types into its `yours` chats; bots' requests get an outside chat (A15)**: Non-owner sends into the assistant's own chats now fail.

- **16. Outside chat preamble: no memory, today's calendar, rules (A18)**: For outside chats, upstream's bot preamble and turn context are not used.

- **17. The ask store, the hold step and the asks list (A19)**: The dispatcher can return a held result instead of running a command, for the assistant only.

## [06. The assistant asks first: policy, holds and hardening](06-assistant-asks-safety.md)

- **F1. Only Orca's tool servers, and held relay tool calls [A22]**: For the assistant only, Claude launches get `strictMcpConfig` (the user's global/project MCP configs are not loaded) and lose `mcp__claude-in-chrome`; Codex threads lose apps, plugins and the user's configured servers.

- **F10. Activity list with undo [A32]**: `BotActivityPanel.tsx` (upstream file) gains the two assistant sections.

- **F13. Another agent for the tool-less parts [A35]**: `bot-chat-session.ts` (upstream) gains one line.

- **F20. An unreadable fork store fails the assistant, not Orca's start [fix]**: `main-process-runtime-launch.ts` is upstream; the fork's call site there gains the guard.

- **F21. The read guard sees who is calling, so the assistant reads its own chat [fix]**: `rpc-call-context.ts` is an upstream file carrying the fork's guard calls; this changes only the fork line.

## [07. Assistant: reading every bot, the nightly review, routines and skills](07-assistant-review-routines.md)

- **2. Search across chats with the assistant [A37]**: Upstream's session search default (off until the owner enables it) is flipped on once, only when the assistant exists and the setting was never touched.

- **4. `USER.md`, the assistant's profile of its owner [A39]**: `buildBotPreamble` / `readBotHomeFiles` are upstream bot code; they read one extra file for every bot (ignored unless the bot is the assistant).

- **5. Message level, quiet hours and daily caps [A40]**: Upstream bot schedule dispatch can now throw for the assistant's bot.

- **7. Review excerpts, sorted by whose words they are [A42]**: `e9daf5ee9c8` also changes `src/main/bots/bot-automation-sessions.ts`: `runtimeBotAutomationSessions(runtime, options)` gains `yours?: true`, and `src/main/bots/bot-memory-tidy-up-runtime.ts`'s `runtimeTidyUpRunner` passes `{ refuseDuringShutdown: true, yours: true }` so the assistant's Tidy-up chat is the owner's, not an outside chat.

- **8. Review stage 1: tool-free runs, the form, Orca's checks [A43]**: The bots minute tick now also runs the assistant's work.

- **15. Learn this [A50]**: `BotActivityPanel.tsx` (upstream) gains one child.

- **18. Provenance fixes for outside chats and Google events**: Upstream ignored all `SENT` mail in the Gmail watcher; now `SENT`+`INBOX` mail is fetched but matches only the assistant's rules for mail to self alone. Known limit (PR #13): Gmail `from=` rules on ordinary bots don't see self-sent mail.

## [08. Desktop and shared chat/bot UX (Dec 3-6)](08-desktop-chat-ux.md)

- **1. Four-state chat condition (Done / Resolve / Working / Needs You)**: Upstream worktree card status slot (`WorktreeCardSlot.tsx`,
  `WorktreeCardStatusSlot.tsx`) shows the fork badge instead of the stock status for chats with a condition.

- **6. Sidebar: Bots header, right-side status, unread dots**: Upstream bell-style unread marker on these rows replaced by the dot.

- **7. Chat actions: Switch provider (model switch), Handoff to bot, natural-language commands**: Upstream `NativeChatSessionOptionPickers.tsx` model menu gains a
  leading fork action group.

- **8. Finish -> Finalize Chat and chat archive**: Upstream "latest request" preview, rewind eligibility and
  quiet-turn rows now skip Orca hidden sends. `ChatFinishPill.tsx`, `ChatFinalizeContextMenu.tsx` and
  `mobile/src/fork-bots/MobileChatFinishPill.tsx` no longer exist.

- **9. Theme default parity and project label under the composer**: Upstream onboarding default theme changed from `dark` to `system`.

- **10. Background runs hidden from every chat list**: Upstream status feed hides more sessions.

- **11. Assistant's own settings from the owner's phone**: Browser automation dispatcher method set narrowed.

- **12. Main chat stays Working while its workers run**: The fork's Agents-list verdict tracker lost its inline busy-parent
  logic (moved to `agent-list-busy-parents.ts`, net -50 lines in the tracker); the publisher now also runs
  without a paired phone while worker lineage exists.

- **13. Get status**: Upstream composer transport gains an own-text send path.

- **14. Clearer, denser project tree**: Upstream sidebar row heights, spacing and indentation changed.

- **15. Suggested replies (Suggest next message)**: Upstream agents' native prompt suggestions (Codex sampling, Claude)
  are suppressed when the setting is on.

- **16. Row menus and long-press options everywhere**: Upstream workspace card context menu leads with a chat group when
  opened from an agent row.

- **18. Provider switch keeps the chat; Copy, Edit and Retry on messages**: Upstream rewind action and context menu rewired through the redo
  hook; upstream locale strings for rewind changed.

- **19. Compact / Normal / Comfortable density**: Upstream spacing inside those regions now scales when density is not normal.

## [09. Mobile app](09-mobile-app.md)

- **1. Top-edge and corner insets on foldables (iPhone Duo), and the revert**: Upstream returned 0 extra top inset outside iOS 26. It now returns the Duo inset in the Duo posture. `topChromeSpace` no longer returns sides of 0.

- **2. Thread rows: status, Finish, unread dot and unread count**: The bell icon for unread is replaced by a dot. Upstream row heights varied.

- **4. Long-press sheets, Switch provider and Handoff on the phone**: "Hand off to an agent" removed from the workspace sheet.

- **5. Claude-style main menu replaces Home's tabs**: Deleted upstream files: `home/tabs/MobileHomeFeedTab.tsx`, `MobileHomeTabBar.tsx`, `home-tab-icons.tsx`, `home-tabs.ts`, `home/MobileHomeBots.tsx`, `home/MobileHomeActiveAgents.tsx` and `home/MobileHomeTasksSection.tsx`. Tab catalog keys are removed from every locale. Home no longer opens on Feed. Usage is no longer a Home tab.

- **6. New chat as the Claude composer menu**: Replaces the stock New chat panel layout.

- **7. Menu drawer over a chat**: The chat header's Back chevron becomes the menu button on new shells. The old button's catalog label is dropped. Back stays on older shells.

- **8. Two panes on wide screens and open foldables; workspace chat list beside chats**: The "Other workspaces" section in the chat sidebar is removed. The left pane beside a chat used to be the computer's workspace list. The "All workspaces on <host>" row was later removed from the sidebar again by e9ffcc51437 (§13).

- **9. iPhone Duo side column: every screen's top-bar buttons**: `host-sidebar-reveal.ts` is deleted. Stock bars no longer always own their buttons. Upstream screens built on `NavBar`/`SheetHeader` change behaviour on a closed Duo automatically through the hook context.

- **10. Bots vs Projects headers, Collapse all, bot chats leave Projects**: Projects is no longer a flat list of project sections under the workspace list. The synthetic "Bots" project group is gone.

- **11. Computer settings on the phone**: Upstream `plugins.setEnabled` / `plugins.setSystemEnabled` accepted any `host-admin` caller. A non-owner phone is now refused. The websocket dispatcher refuses relayed owner-only methods from an unmarked phone.

- **13. Chat sidebar places: Source control, Files and Checks replace the right dock**: Deleted upstream `mobile/src/session/SessionDockColumn.tsx` and `mobile/src/session/use-mobile-dock-resize.ts`. Removed from `mobile/src/storage/preferences.ts`: `DOCK_WIDTH_KEY = 'orca:hostDockWidth'`, `HOST_DOCK_MIN_WIDTH`/`MAX`/`DEFAULT`, `clampHostDockWidth`, `loadHostDockWidth` and the matching save. A stored `orca:hostDockWidth` is left orphaned on devices. `session-panel-host.ts` loses about 49 lines of dock sizing but keeps `SESSION_DOCK_MIN_MAIN_WIDTH` and `shouldShowSessionHeaderChecksAction`.

- **14. Alerts show immediately while the app is open**: Upstream subscribed to desktop notifications only while Home was mounted, and it showed socket alerts only when push was unavailable.

- **16. The assistant's own settings, editable from the owner's phone**: The read-only list from `a390a81d871` (§3) becomes navigable rows.

- **17. Home lists main chats only; bot rows start a new chat; Projects groups fold**: A bot tap no longer opens its Home Chat (in Recents and lists). Workers no longer appear as their own rows in Recents.

- **18. Bot long-press options; every bot entry starts a new chat**: Needs me's bot row no longer opens the Home Chat.

- **20. Switch provider: provider icon tabs, virtualized model search, full-height sheets**: `BottomDrawer` is an upstream component, and the full-height option is new on it.

- **21. Empty top bars collapse; bottom search bar keyboard**: Upstream `NavBar` always kept its full height.

- **24. Chat options on long-press, animated status, and Copy / Edit / Retry on the phone**: `use-finalize-chat-sheet.tsx` (fork file from §7) is deleted. The status chip leaves the composer row.

- **25. UI density on the phone**: Upstream list styles used fixed paddings. They now go through `dense` / `denseRow`.

## [10. Usage, artifacts and worker chats](10-usage-artifacts-worker-chats.md)

- **1. Upstream Antigravity and mobile-usage PRs carried as cherry-picks**: Relative to the fork point, the opt-in setting `antigravityUsageEnabled` and its disclaimer UI are removed, but that matches later upstream. No fork-specific change, with one exception: comparing `git show e6d56eda6b9` and `git show adeb26c56e8` shows the two are identical except one import in `adeb26c56e8`: in `mobile/src/home/tabs/MobileHomeUsageTab.tsx` upstream moves `hasRenderableUsage` out of a grouped import into its own `import { hasRenderableUsage } from '../../accounts/usage/usage-selectors'` line, and the fork's cherry-pick neither removes it from the grouped import nor adds that line.

- **2. DeepSeek (`dsh`) balance in usage**: Deletes upstream `src/main/rate-limits/service/service-muse-usage-fetch.ts`; Muse now goes through `service-standalone-usage-fetch.ts` with unchanged behaviour (intent per commit; not separately tested here).

- **4. Mobile: Usage moved into Settings**: The Home usage tab is now reached from Settings. Later commit `441d22c3550` (another area) renamed `mobile/src/home/tabs/*` to `mobile/src/home/pages/*` (`MobileHomeUsageTab` → `MobileHomeUsageView`, `MobileHomeTabHeader` → page header); use the final names.

- **7. claude.ai pages published from chats, read in the SQLite reader worker**: Upstream `foreign-sqlite-reader-spawn.ts` no longer calls `existsSync` per spawn (affects all upstream worker callers).

- **8. Worker chats get no composer**: Upstream shows a composer in every chat; the fork hides it for workers.

- **9. Host-enforced read-only worker chats; background runs hidden**: People can no longer type into worker chats via RPC. Upstream `orchestration.workerAutoClose` reply gains fields (older clients ignore them). Upstream `rowRetired` ordering changed.

- **9a. Durable `worker` flag on worktree agent rows (host half of `a038db99b92`)**: Upstream's `projectSessionWorker` re-registered a released structured worker on read (`rehydrate`); it no longer does. The `worktree.ps` row shape gains an optional field.

- **11. Willy starts worker chats in its home; fenced commands; new bot chats open on the phone**: Upstream `session-tabs-change-publication` deliver call is now awaited (bounded) for caller-created tabs.

## [11. Audit and security fixes](11-audit-and-security-fixes.md)

- **1. The 54-bug audit commit (`408e92013ad`)**: Stock behaviour changed on purpose in these places:
  - Gitea, Azure DevOps and (with section 2) Bitbucket no longer send env tokens to arbitrary remotes.
  - GitLab MR lists now always use `glabHostnameArgs`.
  - The daemon's `killSessions: false` shutdown keeps sessions.
  - Windows file drops pick the shell family.
  - `setIsExecutingBulk` is removed in favour of leases.
  - `isAssistantChatWithTools` is no longer the default for `withTools`.

- **2. Forge credentials only to allowed API base URLs, R7a-R7c (`976f0d47c9d`)**: Bitbucket over a non-https base URL is now unauthenticated. The old split locale strings are removed.

- **3. Browser file transfers staged only in owned, non-symlink dirs (`9b159ad661e`)**: Staging paths move under the owned root, and the sync startup sweeps become async.

- **6. Quoted cmd resume lines (`27c4c939410`)**: Resume lines targeting cmd change their shape.

- **7. Agent-hook URL validation (`621b07f107f`)**: Stock code parsed any `req.url` and could throw.

- **8. Git symlink detection under symlinked ancestors (`dc330817650`)**: Detection results change for symlinked ancestors.

## [12. Mascots and avatars: fuzzy sea creatures, Willy's picture, host-drawn Slack icons](12-mascots-avatars.md)

- **12.1 Willy's FAS-03 avatar (intermediate default)**: Deleted fork asset `resources/bot-avatars/assistant-orca.png`.

- **12.2 Replace the selectable mascots with F01-F15 (fuzzy sea creatures)**: - 146 files deleted across area 12. Art: `src/shared/bot-mascots/{A1,B1,D1,E1,F1,G1,H1,H2,I1,J1,K2,L2,M1,N1,O1,P3,Q1,R3,S2,T1}`
    each as `.svg`, `.webp`, `-rim.webp` (60 files); `mobile/assets/bot-mascots/<same 20>.webp` (20);
    `src/renderer/src/assets/bot-mascot-cutouts/A1-cut.webp`, `E1-cut.webp`; outfit sheets
    `src/shared/bot-mascots/outfits/{artist,detective,hard-hat,night-shift,party,reviewer,scientist,security,tie}`
    as `.json` + `.webp`, plus `large/` (`.json` + `.webp`) and `small/` (`.webp`) variants (45 files).
  - Code: `bot-mascot-look.ts` (+test), `bot-outfit-art.ts` (+test), `BotMascotBitmapTile.tsx`,
    `BotAvatarOutfits.fixture.tsx`, `BotGroupTurn.outfit.test.tsx`, `BotPictureCarousel.test.tsx`,
    `BotPicturePicker.retired-mascot.test.tsx`, `src/renderer/src/components/icons/HangerIcon.tsx`,
    `mobile/src/bots/mobile-bot-outfit-assets.ts`, `src/shared/bots/bot-avatar-outfit-art.test.ts`.
  - Outfit picking UI and capability removed; the stock mascot set is no longer selectable.

- **12.3 Host-drawn Slack icons and per-mascot default swatches**: Removed renderer drawing (upstream files):
  `use-bot-slack-icons.ts` (+ `.test.ts`, `.performance.test.ts`), `bot-slack-icon-raster.ts`, `bot-slack-icon-rpc.ts`,
  `BotSlackIcon.fixture.tsx`. Mascots default to their swatch instead of sky blue.

- **12.5 Willy defaults to F16, with the owner-picture guard**: `BotController.update` signature gains an options argument.

- **12.6 Mascots for older phone apps as tile uploads**: `bots.list` / `bots.avatar.read` results now depend on client kind.

- **12.7 Mobile list-picture freshness**: Rows no longer keep their own per-row bot read.

## [13. Clickable Needs you cards (Chat and Items, desktop and phone)](13-needs-you-cards.md)

- **13.1 One-click Needs you cards (desktop and phone)**: Upstream allowed an optionless pick-several question without advice; now
  any bare question triggers `no_options`. CLI help and preamble text changed (upstream prompt text).

- **13.2 Answer exactly once, on every surface**: The host's stale-reply refusal now applies even when not `asking`, and to
  closed items.

- **13.4 Phone web eager bundle cap +12 KiB**: Raises a fork budget (the cap was already raised by earlier fork commits
  listed in the same comment block).

## [14. Willy owner authority (owner-chat parity with bots)](14-willy-owner-authority.md)

- **Feature 1: Bot offers require Claude Code and start with no memory sharing**: The offer's `--agent` no longer accepts any agent. Previously the card fell back to the proposer's agent ("Runs on X, like Bot"); that copy and the fallback are removed. Neither is stock Orca behaviour; stock has no offers' memory sharing.

- **Feature 2: `bots.createOffer` bound to the caller's own chat, and fork-gated**: Before this area, any caller that could name a bot chat's `callerSessionId` could post a card. That is now refused.

- **Feature 3: Owner-turn admission in the RPC guard pipeline**: Upstream `RpcDispatcher` called a synchronous context builder. The fork's `guardedRpcCallContext` (fork-foundation area) now returns `RpcContext | Promise<RpcContext>`, and both dispatcher call sites await it. The earlier fork rule "Handing the assistant a workspace is refused whoever asks" is removed.

- **Feature 4: Owner permissions bound to isolated provider inputs**: Upstream delivery admission (`createFreshInputAdmission`) and outgrown retirement are modified. A new retirement reason, `input-isolation`, replaces a live provider process for a Willy owner input where stock Orca would reuse it. The upstream receipt schema gains the optional field `ownerInputFingerprint` on the `journal-row` and `queued-draft` variants. The schema is strict, so older builds reading these receipts would reject them. Not verified whether any older reader exists.

- **Feature 5: Owner turns on native Antigravity (ACP)**: Upstream ACP launch, acquire and event routing are modified as above. The upstream provider-handle append now de-duplicates resumed links.

## [15: Build, packaging, CI, dependency overrides, branding, ratchets](15-build-ci-packaging-ratchets.md)

- **Feature 1: Dependency and security overrides**: - Upstream later added and then reverted a root-wide tar 8 override (`08d20624f0c`, per the `9c7e79ed1dd` message). The fork overrides only the two parents.
  - The docs-site override is broadened from `@vercel/container>tar` to all tar 7 versions.

- **Feature 2: Perf benchmarks and startup budget [P1, P3, P4]**: The computer-use sidecar no longer lives for the whole app session.

- **Feature 4: Test-gate determinism and CI fixes**: `c8b8b48bf7c` changes when upstream's `WorkerDockFailureStrip` resets its Retry continuation (see above). The others change no product behaviour.

- **Feature 5: Orca Pixel artwork and blue icon background**: Stock artwork is removed everywhere. The gray Icon Composer gradient is replaced with solid blue.

- **Feature 6: Mobile TestFlight / EAS build**: Stock builds still use `com.stably.orca.mobile`, because the env override is unset.

- **Feature 8: Mobile web bundle budgets (ratchets)**: The upstream budget constants were raised.

