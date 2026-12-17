# 09. Mobile app

> Note: the commits listed in each section are the authoritative source, and the faithful cherry-pick replay (entry doc section 2.1-2.2) is the proven rebuild path. The How text is a guide to what those commits do, not a replacement for them.

The phone app (`mobile/`, Expo Router + React Native, plus the same code built as the "mobile web" bundle that the phone's web shell loads from the desktop) was reshaped around a Claude-app-style main menu. Stock Orca opened on Home's tab bar (Feed, Agents, Bots, Automations, Usage); the fork opens on one menu (search, Needs me, Bots, Projects, Tasks, Scheduled, Artifacts, Computers, Recents) that also slides over any chat as a drawer. Around that: thread rows got status, unread dots and counts; long-press sheets lead with the fork's chat actions (Switch provider, Handoff to a bot, Finish/Finalize); Home goes two-pane on wide screens and open foldables; on a closed iPhone Duo every screen's top-bar buttons move into the side status column (native screens directly, web-shell pages over two new bridge capabilities); the chat sidebar takes over Source control, Files and Checks from the removed right dock; a paired computer's settings (bots, projects, accounts, plugins) can be edited from the phone; and live-socket alerts show at once. Nearly all of it is phone-only. The desktop side is limited to RPC allowlist entries, an owner gate for plugin writes and relayed owner-only methods, and two new tab-projection flags (`worker`, `botHome`). Commits land between 2026-12-01 and 2026-12-06, mostly via PRs #2, #15, #17, #19 and #20 on `loadxf/orca`.

Replay order: apply the features below top to bottom. The menu (§5) is the base for the drawer (§7), two panes (§8) and the side column (§9). The side-column bridge capabilities (§9) must exist before the bots panel (§12) adds its `bots` button. §16-§25 add the phone halves of features whose desktop/host halves are in area 08 (and areas 02 and 10 where noted). Apply each after its desktop half, because they call RPC methods and read contract fields that the desktop half adds. §16-§25 build on §2-§7.

---

## 1. Top-edge and corner insets on foldables (iPhone Duo), and the revert

**What**: An open, portrait iPhone Duo shows its status bar in a side column and reports a top safe-area inset of 0, so every header sat against the rounded top edge. The root view and the reserved-regions probe now both keep a 20 pt top inset in that posture only. Separately, a header that shares the top status-bar strip on an open foldable keeps a 20 pt clearance on any side that reaches the screen edge, so the rounded corner no longer cuts the Back button. The strip header also sits `spacing.lg` (16 pt) below the top edge. b366be2ab3d set this offset to 8 pt, and 9313da986b7 raised it to 16 pt.

**Why**: PR #2: "The device can report no top inset in this posture. Both native screens and the web shell need the same top clearance." 2752edff6be: "the rounded corner cut the back button."

**How**:

- `mobile/modules/orca-window-controls-inset/ios/OrcaWindowControlsInsetSubscriber.swift`: `WindowControlsInsetProbe.windowControlsTopInset(of:)` now starts from `window.safeAreaInsets.top`, takes the max with the iOS 26 `edgeInsets(for: .safeArea(cornerAdaptation: .vertical)).top`, and, if `isOpenPortraitDuo(window)`, with `duoPortraitTopInset` (20). It returns the excess over the system top. `isOpenPortraitDuo` is compiled only under `#if canImport(UIKit, _version: 9127.0.85)` (iOS 27.1 SDK) and checked with `#available(iOS 27.1, *)`. It requires portrait bounds, a non-empty `window.reservedRegions(kind: .division, options: .includeInactive)` (a fold), and an occlusion rect that fills a side inset of width >= 60 from the top or bottom screen edge.
- `mobile/modules/orca-reserved-regions/ios/OrcaReservedRegionsModule.swift`: the snapshot's `windowSafeAreaInsets.top` gets the same max with `duoPortraitTopInset` (20), through the static `hasPortraitStatusColumn(bounds:insets:occlusions:)`. `hasFoldDivision` and `occlusions` are computed once and reused in `ReservedRegionsSnapshot`. Keep both constants in sync. This module feeds web pages, the other feeds the native root.
- `mobile/src/layout/top-chrome-space.ts`: `topChromeSpace()` now returns the exported type `TopChromeSpace = { left, right, top, minHeight }`. A side equal to 0 becomes `STRIP_CORNER_CLEARANCE` (20), `top` is `STRIP_TOP_CLEARANCE` (`spacing.lg`), and `minHeight = topInset + top`. The new `topChromeSpaceAcross(frame, area, topInset, occlusions)` (added in 63b62c5073b) handles a header spanning only part of the screen, such as a sidebar or drawer. It counts only occlusions that overlap `area` by more than 1 pt.
- `mobile/src/layout/use-top-chrome-space.ts`: `useTopChromeSpace({ acrossArea })` reads `useSafeAreaFrame()` and picks between the two functions.

Per-commit notes:

- `3aadd51b0b3`: first landing on the Assistant branch; adds `duoPortraitTopInset` (20 pt) to both Swift files, `OrcaWindowControlsInsetSubscriber.swift` and `OrcaReservedRegionsModule.swift`, so an open portrait Duo keeps a top inset.
- `7fee2e94ca2`: reverts `3aadd51b0b3` on the Assistant branch byte for byte, because the same Swift patch is tracked on its own branch `loadxf/iphone-duo-top-edge`.
- `8b3297e61ed`: the identical Swift patch on `loadxf/iphone-duo-top-edge`, merged by PR #2; this is the one copy to replay for the 20 pt Duo top inset.

**Tests**: None. PR #2: "Physical device behavior and iOS SDK compilation were not verified."

**Commits**: `3aadd51b0b3` (first landing, on the Assistant branch); `7fee2e94ca2` reverts it there ("The same patch is tracked on its own on loadxf/iphone-duo-top-edge"); `8b3297e61ed` is the identical patch on that branch, merged by PR #2 (`f8174facfff`). All three are ancestors of `main`, and the net result is the patch applied once. When replaying, apply `8b3297e61ed` only. `2752edff6be` adds the corner clearance. The `top` field and `topChromeSpaceAcross` come from `63b62c5073b` / `b366be2ab3d` / `9313da986b7` (see §9).

**Removals / upstream behaviour altered**: Upstream returned 0 extra top inset outside iOS 26. It now returns the Duo inset in the Duo posture. `topChromeSpace` no longer returns sides of 0.

**Gotchas**: The Swift version guard means older Xcode builds skip the Duo branch silently. The two Swift constants are duplicated by design. Native fingerprint (`mobile` native module change) moves, which triggers a native build.

---

## 2. Thread rows: status, Finish, unread dot and unread count

**What**: Bot, workspace and agent rows on the computer page and on Home's lists are one tappable height. Status (Done / Resolve / Working / Needs You) is right-aligned. An unread thread is bold with a green leading dot instead of a bell. Bots and workspaces carry a blue unread count. Willy (the assistant) carries an "Assistant" label and a rule after it in every bot list. An idle chat originally showed a Finish pill here. That pill was later removed by `1e32417f938` (other area: Finish became "Finalize Chat" in menus), and `AgentRowFinishPill.tsx` no longer exists on `main`.

**Why**: PR #15 lists it among the owner's 13 issues: "right-aligned status, Finish, green unread dot instead of the bell, unread counts, one tappable height".

**How**:

- `mobile/src/bots/mobile-bot-row-condition.ts`: `mobileBotRowCondition({ dot, paused, needsYou, agents, workersWorking?, now })` returns a `ChatConditionStatus | null` in this order: `null` when `paused` or `dot === null` (a down host or a kept copy says nothing); `'needs-you'` when `needsYou > 0` or `dot === 'permission'`; `'working'` when `dot === 'working'` or `workersWorking > 0`; `'done'` when the bot's home has no agent rows; otherwise the condition of its newest agent row (largest `agentRowTimeAt`) through `agentRowChatCondition(latest, agents, now)`, so the desktop's verdict beats the phone's clock (that last step is the final shape from later area-08 work). `unreadAgentThreadCount(agents)` counts rows whose `activity?.unread === true`.
- `mobile/src/agents/presentation/ThreadLeadingMark.tsx`: `ThreadLeadingMark({ state, unread, workingMode? })` draws `AgentStateDot` only for the live states `working | monitoring | blocked | waiting | permission` (`isLiveThreadState`; `working` with `workingMode === 'monitoring'` draws `monitoring`); otherwise a green `ThreadUnreadDot` (screen-reader label `agents.list.unread`) when `unread`, else an empty slot of `AGENT_STATE_DOT_SIZE` so every row's text starts at the same edge. Done/Resolve are read on the right, never in this slot.
- `mobile/src/fork-bots/MobileUnreadCountBubble.tsx`: `MobileUnreadCountBubble({ count })` renders nothing at `count <= 0`, else a 16 pt `accentBlue` pill showing the number (`99+` above 99), labelled `fork.bots.unreadChats_one/_other`. Bot rows pass `unreadAgentThreadCount` of the bot home's agents (0 when the host is down, in `MobileBotHomeRow.tsx`; Home's rows get `unreadChats` from `home-bot-row-views.ts`), and `WorktreeAgentList.tsx` uses the same count for workspaces.
- `mobile/src/bots/BotSearchMatches.tsx`: search matches for bots, split out of the row.
- Row rewrites: `mobile/src/bots/MobileBotHomeRow.tsx`, `mobile/src/agents/MobileAgentListRows.tsx`, `mobile/src/home/bots/MobileHomeBotRow.tsx`, `home-bot-row-views.ts`, `home-bot-rows.ts`, and `mobile/src/worktree/agent-lineage/presentation/WorktreeAgent{Row,List,Summary,ChildDisclosure}.tsx`, `mobile/src/worktree/row-presentation/WorktreeListRow.tsx` (+ `worktree-list-row-styles.ts`).
- Data plumbing: `host-bot-entries.ts`, `host-bot-listing.ts`, `host-bot-row-facts.ts`, `host-bot-sections.ts`, `host-bots-read.ts`, `use-host-bots.ts`, `use-mobile-bots-list-parts.tsx`. `workspace-list-types.ts` gains row fields.
- Status and unread come from the host's mobile session tab projection (`unread`, `chatStatus` on `RuntimeMobileSessionAgentTab` in `src/shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts.ts`). Those already existed or come from other areas. This commit adds no RPC.

**Tests**: `mobile/src/bots/mobile-bot-row-condition.test.ts`.

**Commits**: `81050bf0eaf`.

Per-commit notes:

- `81050bf0eaf`: rewrites the bot, workspace and agent rows to share one tappable height, right-aligned status, a green unread dot replacing the bell, and blue unread counts on bots and workspaces.

**Removals / upstream behaviour altered**: The bell icon for unread is replaced by a dot. Upstream row heights varied.

**Gotchas**: These rows are shared by every list, so they land together (commit message). Later status-icon work (icons only, word as label) is described for the phone in §22 (`8322182ab96`), with the desktop half in area 08. The workspace drawer's rows were matched to these lists by `cd33f5c11a0` (§22).

---

## 3. Willy's settings on the phone: Personal assistant block

**What**: Opening the assistant's (Willy's) bot settings on the phone starts with a "Personal assistant" block. It lists Always allow, What powers it, Quiet hours and limits, and Routines read-only, with a note to change them on the computer.

**Why**: a390a81d871: "The assistant-only settings live in the desktop window, so the phone lists them read-only with a note to change them on the computer."

**How**: `mobile/src/bots/MobileBotSettingsRoot.tsx` renders `MobileAssistantSettingsIntro` when `props.isAssistant`. Catalog keys are under `fork.assistant.settings.*`, `fork.assistant.always.*`, `fork.assistant.check.*`, `fork.assistant.limits.*` and `fork.assistant.routines.*` in `mobile/src/i18n/locales/en.json`. PR #19 later made these editable on the owner's marked phone through `bots.fork.assistantSettings`, `bots.fork.setAssistantAlwaysAllow`, `bots.fork.setAssistantLimits`, `bots.fork.setAssistantRoutines` and related methods, which are listed in `src/main/runtime/rpc/server/runtime-rpc-mobile-bot-methods.ts`. The phone pages for that are described in §16 below. The desktop gate and RPC handlers are in area 08 §11 (`bd1734a1fc8`).

**Tests**: None in this commit.

**Commits**: `a390a81d871`.

**Removals / upstream behaviour altered**: None (fork-only screen).

**Gotchas**: None recorded.

---

## 4. Long-press sheets, Switch provider and Handoff on the phone

**What**: Long-pressing a workspace, one of its agents, or a Projects row offers the chat's actions first: Switch provider, Handoff to bot and Finish (later Finalize Chat). "Hand off to an agent" is gone. Handoff targets bots only, and a workspace with no chat can still move under a bot. Switch provider lists each provider's live models, not the saved seed. It retries once after 3 s when a starting computer answers with no providers, and an empty or failed list offers Try again. Rows show a drawn chevron, not the word "chevron". A phone not marked as the owner's no longer sees the raw `fork_memory_not_shared: ...` code when it opens Willy's chat. It gets a sentence saying where the chat opens and how to mark the phone.

**Why**: PR #15: "Switch provider (renamed) lists live providers and models and switches in place or to another provider; Handoff lists bots only and opens the new chat; refusals show inside the sheet." f5a1d0afcf0: "The saved-only read could still hold the built-in seed (GPT-5.6 ...), so the phone listed models the computer no longer offers." eb55751e3b2: "A computer still starting can answer with no providers." e5286cd69e5: the error text read the global translator during render, "which the React Compiler hazard check refuses".

**How**:

- `mobile/src/fork-bots/fork-chat-menu-actions.ts`: `forkChatMenuActions(...)` builds the sheet's leading actions. `chatPanelActions(...)` builds the same list for the in-chat panel.
- `mobile/src/fork-bots/workspace-row-chat-session.ts`: `workspaceRowChatSessionId(...)` picks the chat a workspace row acts on.
- Sheet wiring: `mobile/src/agents/use-agent-list-row-actions.tsx`, `mobile/src/host-screen/host-screen-overlays.tsx`, `use-host-screen-state.ts`, `workspace-actions/use-workspace-row-menu-actions.ts`. The "hand off to an agent" key is dropped from all 11 locale catalogs, and new keys go in `en-runtime-required.json`.
- `mobile/src/fork-bots/mobile-switch-providers.ts`: per-`RpcClient` cache (`WeakMap`), `useMobileSwitchProviders`, `usePrefetchMobileSwitchProviders`, `refreshMobileSwitchProviders`. It reads models through `callAgentSession(..., 'agentSession.modelCatalog', ...)` with a 35 s timeout (past the host's own 30 s listing wait). Constants: `MODEL_CATALOG_WAITS = 3`, `EMPTY_LIST_RETRY_MS = 3_000`, `FRESH_MS = 60_000`, `SESSIONS_KEPT = 32`. The current file was later reshaped by `ead92ecf08d` (other area: provider tabs, faster) and `db9efe7bf23` (icon tabs and model search, §20).
- `mobile/src/fork-bots/mobile-fork-chat-actions.ts`: RPC calls `bots.fork.settings`, `bots.list`, `bots.agentChoices`, `bots.fork.continueWithModelLimit`, `bots.fork.switchChatModel`, `bots.fork.handoffChat`, `bots.fork.finishChat`. Refusals map to `fork.chatActions.assistantChatNotYours` / `fork.chatActions.notYourPhone`. Error wording takes the caller's `t` (e5286cd69e5).
- `mobile/src/fork-bots/MobileForkChatActionBodies.tsx` (retry and Try again), `MobileChatSessionActionsSheet.tsx` (`navigates` instead of `accessory="chevron"`).
- `mobile/src/session/native-chat/agent-session/use-mobile-structured-read-error.ts`: maps the assistant refusal to readable text.
- Desktop dependency: the methods above must be on the phone's allowlist in `src/main/runtime/rpc/server/runtime-rpc-mobile-bot-methods.ts` (`MOBILE_BOT_RPC_METHODS`) and are implemented in the bots area (02/03/14). `agentSession.modelCatalog` is upstream.

Per-commit notes:

- `6f5d0a90d27`: adds `forkChatMenuActions` and `workspaceRowChatSessionId`, puts Switch provider, Handoff to bot and Finish first in workspace, agent and Agents-tab long-press sheets, and removes "Hand off to an agent" from all 11 locales.
- `49853cf45da`: maps the `fork_memory_not_shared` refusal in `use-mobile-structured-read-error.ts` and `mobile-fork-chat-actions.ts` to an English sentence explaining where Willy's chat opens and how to mark the phone.
- `1b3b2cb178a`: in `MobileChatSessionActionsSheet.tsx` the Switch provider and Handoff rows pass `navigates` instead of `accessory="chevron"`, which `ListRow` had printed as the word.

**Tests**: None added in these commits.

**Commits**: `6f5d0a90d27` (sheets), `f5a1d0afcf0` (live models), `49853cf45da` (refusal text), `e5286cd69e5` (translator fix), `1b3b2cb178a` (chevron), `eb55751e3b2` (retry).

**Removals / upstream behaviour altered**: "Hand off to an agent" removed from the workspace sheet.

**Gotchas**: Do not read `i18n.t` during render in mobile code: the React Compiler hazard check fails it.

---

## 5. Claude-style main menu replaces Home's tabs

**What**: Home is one menu. Its final shape on `main`: a bar holding the sidebar/menu and Search buttons, with no "Orca" title row; a search over bots and chats; rows for Needs me (orange count), Bots, Projects, Tasks, Scheduled, Artifacts and Computers; then Recents (single lines with the bot's face or agent mark, an orange needs-you dot or blue unread dot) and View all. Settings (round, left) and a dark New chat button (right) sit at its foot. Each row opens its page over the menu, sliding in from the right, with Back, Android Back and a left-edge swipe returning to the menu. Pages:

- Needs me: bots with something waiting, then chats outside the bots that wait. A bot worker's wait counts once, under its bot.
- Bots and Scheduled: the old Bots and Automations tabs.
- Projects: the old Agents list, grouped by project.
- Artifacts: each connected computer's published artifacts, opening at their share links.
- Computers: the paired computers and Pair.
- Tasks: moved from Computers into the main menu.

Feed, Agents, Usage and Automations tabs, the tab bar and Feed's sections are gone. Usage moved into Settings (`app/usage.tsx`).

**Why**: PR #17 ("Redesigns the phone app around a Claude-style menu"). 708e2ee09b3: "The menu loses its grouped cards and tiles for the Claude app's plain list". 15aa96cc701 and PR #20 items 4 and 18 (owner feedback). b9e2ea904f3: Needs me "counted and listed them twice". 37081a07d32: computer actions moved "so Home has room for the menu drawer's wiring under its line limit". 93a688289b7: on a closed Duo the title bar "held only the 'Orca' title".

**How**:

- `mobile/src/home/MobileHomeScreen.tsx` hosts `MobileHomeMenu` and the open `MobileHomeMenuPage`. Motion comes from `mobile/src/home/home-motion.ts` (`HOME_EASE_OUT`).
- `mobile/src/home/menu/`: `MobileHomeMenu.tsx`, `MobileHomeMenuBar.tsx` (`useMenuBarButtons`), `MobileHomeMenuRows.tsx`, `MobileHomeMenuSearchResults.tsx`, `use-home-menu-search.ts`, `MobileHomeRecentChats.tsx`, `recent-chats.ts`, `MobileHomeMenuPage.tsx` (type `HomeMenuPage`, edge swipe), `MobileHomeMenuPageContent.tsx`, `MobileHomeNeedsMePage.tsx`, `needs-me.ts` (`needsMeChats`, `botWaitingChat`), `MobileHomeChatsPage.tsx` (View all), `MobileHomeComputersPage.tsx`, `use-home-tasks-open.tsx` (`useHomeTasksOpen(connectedHosts)`), `menu-list-styles.ts`, `artifacts/MobileHomeArtifactsPage.tsx` and `artifacts/mobile-artifacts-read.ts`.
- Behaviour rules (read at `main`):
  - `HomeMenuPage = 'needs-me' | 'bots' | 'projects' | 'scheduled' | 'artifacts' | 'computers' | 'chats'` (`chats` is View all). `MobileHomeScreen` holds the open page in state; `null` shows the bare menu.
  - Menu counts (`HomeMenuCounts`, computed in `MobileHomeMenu`): `needsMe = bots.needsYou + needsMeChats(...).length`; `bots = bots.rows.length`; `active = activeAgents.length` (Projects row value "N active"); `computers = sortedHosts.length`; `online` = hosts whose `hostStates[id] === 'connected'` (Computers row value "N of M online", or a single-host wording). The Needs me badge is drawn orange only when `needsMe > 0`, with label `home.menu.placeWaitingLabel_one/_other`.
  - `needsMeChats(data)` = `agentsNeedingYou` minus rows where `isBotChatRow(row, botChatWorkspaces(data))`, so a bot's own chats and its workers' count once in the bot row. `botWaitingChat(data, row)`: for a `kind === 'bot'` row, the first waiting chat in the bot's home worktree (`botHomeWorktreeId`) on the same paired host; if none and the bot runs on the local execution host, the first waiting chat in one of its workers' worktrees (`workerIdsByHome`); else `null` (only items or access requests wait, which the bot panel holds).
  - Recents: `recentChatRows(agentList, query = '')` runs `buildAgentList` with `{ ...DEFAULT_AGENT_LIST_VIEW, groupBy: 'desktop', showWorkers: false }` and `hostFilter: null`, flattens sections, drops worker rows (`isWorkerAgent`), and sorts by `timeAt` descending. The menu shows a capped slice (`RECENT_CHATS_SHOWN`, §23); View all opens `chats` with the full list.
  - Search: `useHomeMenuSearch()` returns `{ searching, query, setQuery, open, close }`; `close()` also clears the query. While searching, `MobileHomeMenuSearchResults` replaces the rows with bots and chats matching `query`; Back closes search before it leaves the menu (an effect in `MobileHomeMenu`).
  - Page motion (`MobileHomeMenuPage`): push in 280 ms, pop 220 ms, fade 160 ms under Reduce Motion, easing `HOME_EASE_OUT`. Edge swipe: a `Gesture.Pan` enabled only when `onBack` is given, `hitSlop` 24 pt from the left edge, `activeOffsetX(10)`, `failOffsetY([-12, 12])`; on release it goes back when `translationX > width * 0.35` or `velocityX > 600` (calls `onBack` after the pop animation), else springs back to 0.
  - Artifacts: `readMobileArtifacts(client, cursor?)` calls `artifacts.mobileList` (`{ cursor }` only when paging) and returns `MobileArtifactsPage`: `{ kind: 'listed', artifacts: { slug, title, updatedAt, shareUrl }[], nextCursor? }`, `signed-out` (host status `reconnect-required`), `unconfigured` / `failed` (with `message`), or `update-needed` when the error is a mobile-method-unavailable error (an older computer). Every variant carries `chatArtifacts` (`{ url, title, publishedAt, chat: { sessionId, name, workspaceId, executionHostId } | null }`); a chat artifact is kept only if it is an `https` `claude.ai` URL with path `/artifact/<id>` or `/code/artifact/<id>` and no port, credentials, query or hash, or an `https` link on `orca.dev` / `onorca.dev` or a subdomain. A cloud artifact's `shareUrl` must pass the same Orca-site check.
- Kept tab views move from `home/tabs/` to `home/pages/` and take page names (441d22c3550, no behaviour change): `MobileHomeProjectsPage`, `MobileHomeBotsPage`, `MobileHomeScheduledPage`, `MobileHomeUsageView`, `MobileHomePageHeader`, `MobileHomePageEmpty`, `MobileHomePageComputer`, `MobileHomeFab`, `MobileHomeProjectsBottomBar`, `MobileHomeBotsBottomBar`, `MobileHomeAutomationRows`, `MobileHomeUsageMeter`, `home-usage-cards.ts`, `mobile-home-usage-styles.ts`.
- `mobile/src/home/use-home-host-actions.tsx`: `useHomeHostActions` takes a paired computer's long-press sheet and remove-confirm out of `MobileHomeScreen` (37081a07d32, unchanged behaviour).
- Needs-me dedupe (b9e2ea904f3): `mobile/src/bots/host-bot-worker-lines.ts` and `home-bot-row-views.ts` (`workerIdsByHome`). Later `00ab7501601` moved the shared part into `mobile/src/home/bots/bot-chat-workspaces.ts` (`botChatWorkspaces`, `isBotChatRow`), which `needs-me.ts` now uses.
- Empty states and swipe-back (a10b5053660): `MobileHomeHostList.tsx`, `MobileHomeBotsPage.tsx`, `MobileHomeMenuPage.tsx`.
- Polish (8d656a22125): one row style (`menu-list-styles.ts`), 8 pt dots, Back closes search first, a 44 pt Cancel, Offline instead of disabled, and plural screen-reader labels (`en-runtime-required.json`).
- No title row (15aa96cc701, 93a688289b7, 996a5eab244): `MobileHomeMenu.tsx` drops the title. 996a5eab244 restores the top inset the dropped bar used to supply. `MobileHomeTasksSection.tsx` (upstream) is deleted. Tasks leaves `host-screen/host-screen-header.tsx` and `MobileHomeComputersPage`.
- Artifacts desktop dependency: the RPC method `artifacts.mobileList` is called by `mobile/src/home/menu/artifacts/mobile-artifacts-read.ts`. It is implemented in `src/main/runtime/rpc/methods/artifacts/artifacts.ts` (commit `25dff57c807`, area 10) and allowlisted for phones in `src/main/runtime/rpc/server/runtime-rpc-mobile-paired-desktop-methods.ts` (`PAIRED_DESKTOP_METHODS`). The phone opens only share links whose host is `orca.dev`/`onorca.dev` (and subdomains) or `claude.ai`.

**Tests**: `mobile/src/home/pages/home-usage-cards.test.ts`. It was not unchanged: at the fork point it was `mobile/src/home/tabs/home-usage-cards.test.ts` with 102 lines. `adeb26c56e8` (upstream PR #54977, "automatically render all desktop usage providers in Home Usage tab", landed on `main` on 2026-12-02 and is not one of this area's commits) expanded it, and `441d22c3550` then moved it to `home/pages/`. On `main` it has 327 lines. `mobile/src/home/menu/recent-chats.test.ts` was added later by `a038db99b92` (§17).

Per-commit notes:

- `2334704ca10`: adds `mobile/src/home/menu/` (menu, bar, rows, search results, recents, page host, Needs me, Chats, Computers, Artifacts pages) and deletes the Feed tab, tab bar and tab icons, so Home opens on the menu.
- `a10b5053660`: gives the Bots page its empty state when no bot exists anywhere, drops the Computers page's repeated title heading, and adds the 24 pt left-edge swipe back in `MobileHomeMenuPage.tsx`.

**Commits**: `2334704ca10` (menu), `441d22c3550` (rename), `37081a07d32` (hook split), `708e2ee09b3` (Claude look), `b9e2ea904f3` (Needs me once), `8d656a22125` (polish), `a10b5053660` (empty states, swipe-back), `15aa96cc701` (no title row, Tasks row), `93a688289b7` (no title bar on a closed Duo), `996a5eab244` (keeps the top inset; fixes 93a688289b7).

**Removals / upstream behaviour altered**: Deleted upstream files: `home/tabs/MobileHomeFeedTab.tsx`, `MobileHomeTabBar.tsx`, `home-tab-icons.tsx`, `home-tabs.ts`, `home/MobileHomeBots.tsx`, `home/MobileHomeActiveAgents.tsx` and `home/MobileHomeTasksSection.tsx`. Tab catalog keys are removed from every locale. Home no longer opens on Feed. Usage is no longer a Home tab.

**Gotchas**: `MobileHomeScreen.tsx` has a max-lines limit, which is why logic keeps moving into hooks. Upstream edits Home often (`mobile/src/home/**`), so expect heavy conflicts. Re-port upstream Home changes into the page files instead of resurrecting tabs.

---

## 6. New chat as the Claude composer menu

**What**: New chat's choices form a card of rows that each show the current pick: Bot (assistant first and default), Agent, and Project (opens New workspace). Bot and Agent open their lists inside the card with a back arrow. Only bots on a connected computer are offered. The default bot is fixed when the card opens. A double tap starts one chat. The dimming reaches under the status bar, and a screen reader stays in the card. Cancel and Back cannot drop a chat that is already starting.

**Why**: 787c0dd03fb (Claude app look). af45c5c71d1: "a kept row of one still dialing would only fail to start", "a re-sort can't swap it", "A double tap starts one chat, not two". 454ec83e134 (adversarial review): "the chat used to open anyway after the panel closed".

**How**: `mobile/src/home/new-chat/MobileNewChatPanel.tsx` and `mobile/src/home/new-chat/use-new-chat.ts` (`useNewChat`). Opened from `MobileHomeScreen` and from the side column's New chat (§9).

**Tests**: None.

**Commits**: `787c0dd03fb`, `af45c5c71d1`; the Cancel/Back fix is in `454ec83e134`.

**Removals / upstream behaviour altered**: Replaces the stock New chat panel layout.

**Gotchas**: None recorded.

---

## 7. Menu drawer over a chat

**What**: A chat's top-left button wears the sidebar mark and opens the menu as a drawer over the chat. The chat stays visible, dimmed, beside the drawer, as in the Claude app. The drawer's sidebar button, a swipe left, a tap on the chat, or Back closes it onto the chat with nothing to reload. A pick in the drawer (a page, chat, bot, New chat, Tasks) is handed to Home, and the drawer returns there. Settings opens over the chat. Before the drawer opens, the chat runs Back's checks (unsaved Markdown drafts are offered to copy or discard, dictation finishes). The drawer is a real modal: a screen reader stays in it, and the dimming covers the status bar. It hides while another screen is pushed over it, so its close cannot pop that screen. On a closed Duo it stays clear of the side status column, and on an open book-posture foldable it ends at the fold. The app remembers the last chat shown, and while it does, the menu's top-left button reopens that chat.

**Why**: f85d0cde98d: replaces leaving the chat for Home (the first version, e5f6778eab5, left the chat for the menu). 29e79389220 and 454ec83e134 fix review findings ("leave an invisible drawer catching every touch"). c5ffc78b01b: "a pick in the drawer can close the chat". 9a2e0f0a978: "it no longer runs under the side status column".

**How**:

- Route `mobile/app/menu.tsx` exports `MobileMenuDrawer`. In `mobile/app/_layout.tsx` the `menu` screen is registered with `presentation: 'transparentModal'`, `animation: 'none'` and a transparent `contentStyle`. The `usage` screen is registered too.
- `mobile/src/home/menu/MobileMenuDrawer.tsx`: draws in a RN `Modal` with reanimated slide. Constants: `OPEN_MS 280`, `CLOSE_MS 220`, `DRAWER_SHARE 0.86`, `DRAWER_MAX_WIDTH 420`, `DRAWER_MIN_FOLD_WIDTH 300`, `SWIPE_CLOSE_SHARE 0.3`, `SWIPE_CLOSE_VELOCITY 600`. It reads `useWindowSafeAreaInsets()` because a modal is outside `SideSafeArea`, and `useFoldSplit()`. Its query param `panel` selects the bots-only panel (§12).
- `mobile/src/home/menu/home-menu-bridge.ts`: a module store, because Home owns every computer's connection. `publishHomeMenuData(data | null)`, `useHomeMenuData`, `useKeepHomeReading` (a reader count, so Home keeps reading while the drawer or Settings > Usage shows its data), and `requestHomeMenuIntent(intent)` with `HomeMenuIntent` = `page | chat | bot | session | new-chat | tasks`. `mobile/src/home/use-mobile-home-data.ts` publishes and withdraws on unmount. `mobile/src/home/usage/MobileUsageScreen.tsx` borrows the data.
- `mobile/src/home/menu/last-chat-store.ts`: `rememberLastChat(params)`, `readLastChat`, `useLastChat`. It is set from `mobile/app/h/[hostId]/session/[worktreeId].tsx` and follows the tab shown last. It forgets a chat whose computer is unpaired.
- `mobile/src/session/MobileSessionHeader.tsx`: the leading button becomes the menu button when `useMenuDrawerGrant()` is true, else Back.
- `mobile/src/files/session-documents/use-mobile-session-markdown-actions.ts`: the draft/dictation leave-hold now also guards the menu button.
- Web-shell gating: `mobile/src/session/use-menu-drawer-grant.ts` (native, always `true`) and `.web.ts` (reads `BRIDGE_MENU_DRAWER_GRANT = 'menuDrawer'` from `getShellSession().grants.native`). The grant is defined in `mobile/src/mobile-web-shell/bridge/protocol/bridge-frame-fields.ts` and added to `BRIDGE_SHELL_GRANTS`. The `.web.ts` override is registered in `mobile/web-entry/web-overrides.json` with its reason.

**Tests**: None specific.

**Commits**: `e5f6778eab5` (chat's top-left opens the menu, intermediate: left the chat), `f85d0cde98d` (drawer; supersedes the leave-the-chat path and restores the chat's leave path), `29e79389220` (modal, live data, last-chat tab), `c5ffc78b01b` (settle the chat first, `menuDrawer` grant, Back kept on older apps with translations restored), `9a2e0f0a978` (insets and fold), `454ec83e134` (review fixes: hide under pushed screens, search Back, New chat, last chat shown, Needs me loading, Finalize alerts, status icon a11y in `MobileChatConditionBadge.tsx`, `use-finalize-chat-sheet.tsx`, `MobileBotChatRows.tsx`, `WorktreeAgentRow.tsx`, no app-move banner in the drawer).

**Removals / upstream behaviour altered**: The chat header's Back chevron becomes the menu button on new shells. The old button's catalog label is dropped. Back stays on older shells.

**Gotchas**: The drawer must never be left mounted invisibly: 454ec83e134 fixed a state where it swallowed all touches. Any pick inside the drawer must go through `requestHomeMenuIntent`. Opening chats directly from the drawer breaks the one-connection-owner model.

---

## 8. Two panes on wide screens and open foldables; workspace chat list beside chats

**What**: On an open book-posture foldable (the iPhone Duo open), Home puts the menu in the half before the fold and the open page after it. On other wide screens (iPad, open Android foldable) the menu is a 360 pt sidebar. The page pane shows Needs me until a row picks another page. The picked row is marked, and that pane has no Back or edge swipe. Beside a chat on tablets and open foldables, the left pane is now that workspace's chat list. It has a permanent Main section (the bot's Home chat, or the first non-worker chat), an All workspaces row back to the computer, and a header that opens the menu. The chat header's icon shows or hides the pane. Other workspaces is gone, and bot background runs are never listed. New bot chats land reliably: the open retries after a reconnect and holds the requested tab until the desktop lists it, so the screen no longer falls back to the Home chat. Group chats keep the computer listing beside them. The computer page's left pane offers Open menu instead of a Hide sidebar that could not reopen.

**Why**: bfb8ffa8672 ("so nothing runs across the crease"). 786e9dad920. c08076c3163: the screen "fell back to the Home Chat". PR #19: "New bot chats land reliably".

**How**:

- `mobile/src/home/menu/home-panes.ts`: `useHomePanes()` returns `{ menuWidth, gap } | null`. It uses `useFoldSplit()` (vertical fold with `start >= MENU_PANE_MIN_WIDTH` (300) and `size - end >= PAGE_PANE_MIN_WIDTH` (320)), else `useResponsiveLayout().isWideLayout` gives width 360. Every page component takes a pane flag (Chats, Computers, NeedsMe, Artifacts, Bots, Projects, Scheduled).
- Session sidebar (786e9dad920): `mobile/src/session/tabs/MobileSessionSidebar.tsx`, `MobileSessionSidebarStage.tsx`, `MobileSessionSidebarTabs.tsx`, `mobile-session-tabs-sheet-sections.ts` (Main section), `mobile-session-tabs.ts`, `use-mobile-session-sidebar.ts`, `mobile/src/terminal/session/inventory/mobile-terminal-records.ts`, `mobile/app/h/_layout.tsx`. Deleted: `MobileSessionOtherWorkspaces.tsx`, `mobile-session-other-workspaces.ts` (both upstream).
- Desktop dependency (786e9dad920): the host marks chats. `src/main/runtime/session-lifecycle/projection/mobile-session-chat-roles.ts` exports `withoutBackgroundRunTabs`, `withChatRoleMarks` and `projectTabsWithChatRoles`, which wraps the existing `projectTabsWithBotHomePins`. It is called from `OrcaRuntimeWithPruneMobileSessionTabGroupLayout` in `prune-mobile-session-tab-group-layout.ts` with `getExistingOrchestrationDb()` and `this.lookAround`. The wire contract `RuntimeMobileSessionAgentTab` in `src/shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts.ts` gains optional `worker?: true` and `botHome?: true` ("Old hosts omit it"). The same file's `listedWorking`/`childNeedsYou` come from other areas. This rides the existing mobile session tabs stream. There is no new RPC method.
- Reliable new bot chats (c08076c3163): `mobile/src/session/use-mobile-structured-session-opening.ts` adds `MobileStructuredSessionOpenOutcome = 'done' | 'stale' | 'superseded'` and retries `stale`. `mobile/src/session/tabs/use-notification-pane-navigation.ts` holds the requested pane. `mobile/src/host-screen/host-screen-header.tsx`, `use-host-screen-controller.ts`, `mobile/app/h/_layout.tsx`. The Hide sidebar key is removed from the locales.

**Tests**: None added.

**Commits**: `bfb8ffa8672`, `786e9dad920`, `c08076c3163`.

**Removals / upstream behaviour altered**: The "Other workspaces" section in the chat sidebar is removed. The left pane beside a chat used to be the computer's workspace list. The "All workspaces on <host>" row was later removed from the sidebar again by e9ffcc51437 (§13).

**Gotchas**: `withChatRoleMarks` reads the orchestration DB only if it already exists (`getExistingOrchestrationDb`). Do not create it from a projection.

---

## 9. iPhone Duo side column: every screen's top-bar buttons

**What**: On a closed iPhone Duo, which shows its status bar as a column down one side, every screen's top-bar buttons go into that side column, with New chat at the bottom. This covers the Home menu (sidebar, Settings, Search, New chat), Home pages, Settings and its sub-screens, the chat header and every web-shell page. Final order: the main-menu button first, the chat's tab count right under it, Back below the clock, then other leading buttons; ⋯ and New chat at the bottom. The column's New chat runs the page's leave guards first (drafts, dictation, file and automation edits). Column claims stack, so a sub-page opened over a screen holds the column, and closing it hands the column back without a re-claim (also when the menu drawer uncovers a screen). Menus open beside the column button. Open in portrait, the menu header shares the top strip beside the clock. Open on its side, the two-pane layout keeps its own bars. A chat opened from a computer shows Back to that computer. Every screen's bar also leads with the main-menu button outside the Duo.

**Why**: 63b62c5073b ("as Apple and Claude do on the iPhone Duo"). b366be2ab3d, 9313da986b7, 8799c8161fa (PR #20 items 2, 13, 21). c615ac4f0e7: a stale onPress meant "Back in a bot group during dictation left the room". 5c656efcfb0: "no page bar ... ever claimed the closed iPhone Duo's side column, and no page leave guard ever registered", because the web shell's HostStack "never provides the focused-route key IsFocusedContext is computed from".

**How** (native):

- `mobile/src/layout/side-rail.tsx`: `SideRailProvider`, `useSideRailStrip`, `useHasSideRail`, `useSideRailContent(node)`. Stacking is through `markSideRailFocused(owner)` / `isSideRailFocusedLast(owner)`.
- `mobile/src/components/nav-bar/`: `nav-bar-rail-context.ts` (`NavBarRailContext`, `NavBarRailHookContext` defaulting to `useBarOwnButtons`, `NavBarRailCollectorContext`, `setRailPressAnchor`/`railPressAnchor` for menus beside the button), `nav-bar-rail.tsx` (`useNavBarRail`, which moves a bar's leading/trailing buttons into the column, adds the main-menu button if `holdsSidebarButton` is false, and routes `/menu`), `nav-bar-rail-order.ts` (`railTopOrder`, `holdsSidebarButton`, keyed on lucide `PanelLeft*` icons), `nav-bar-rail-page.tsx` (`usePageNavBarRail`, the web-shell page variant), `page-bar-rail-claims.ts` (`createPageBarRailClaims(post)`: the newest-mounted claim holds the column), and `page-leave-guards.ts` (`usePageLeaveGuard`, `leavePageThroughGuards`). `NavBar.tsx`, `SheetHeader.tsx`, `NavBarButton.tsx` (`NavBarButtonInRailContext`), `PullDownMenu.tsx`, `pull-down-menu-placement.ts` and `PageTitle.tsx` consume them.
- Hook point into upstream: `mobile/app/_layout.tsx` wraps `SideSafeArea` + `Stack` + `BotLinkRouter` in `<NavBarRailHookContext value={useNavBarRail}>`. `mobile/app/_layout.web.tsx` is also touched.
- `mobile/src/navigation/use-screen-focused.ts`: `useScreenFocused()` reads focus from the screen's navigation (as `useFocusEffect` does) and replaces `IsFocusedContext`.
- Home: `mobile/src/home/menu/MobileHomeMenuRail.tsx` (`MobileHomeMenuRail`, `MenuRailColumn`, `menuRailFits`, `usePublishedMenuRail`). `home-page-rail.tsx` was added in b366be2ab3d and deleted in 9313da986b7 when the generic nav-bar rail replaced it.
- Chat: `mobile/src/session/MobileSessionHeaderRail.tsx` (`MobileSessionHeaderRail`, `sessionHeaderRailFits`), `session-tab-count.ts` (`sessionTabCount`, `sessionTabCountLabel`), `tabs/MobileSessionTabsButton.tsx`, `MobileSessionHeaderMoreMenu.tsx`. `mobile/src/layout/host-sidebar-reveal.ts` (upstream) is deleted.
- Leave guards wired in `mobile/src/dictation/mobile-dictation-leave-hold.ts`, `mobile/src/files/preview/use-mobile-file-preview-back.ts`, `use-mobile-session-markdown-actions.ts`, `mobile/src/automations/MobileAutomationsScreen.tsx`, `mobile/src/bots/use-mobile-bot-group-dictation.tsx`.
- c615ac4f0e7: `nav-bar-rail-page.tsx`'s collector updates the same entry in place when a button's shape is unchanged, so the described bar always points at the newest `onPress`.

**How** (web shell bridge; the page runs in a WebView and cannot draw in the side inset):

- Capability `headerRail` (chat route only, optional grant): `mobile/src/mobile-web-shell/bridge/native-capabilities/bridge-header-rail.ts`. It defines `BRIDGE_HEADER_RAIL_GRANT = 'headerRail'`, notifies `header-rail-claim` and `header-rail-new-chat` (page to shell), the frame `headerRailPress` (shell to page), and buttons `back | menu | more | tabs | newChat | bar | bots` with a zod anchor schema. Page side: `mobile/src/session/use-session-header-rail.web.ts` (native file `use-session-header-rail.ts` draws nothing) and `bridge/client-state/bridge-client-header-rail.ts` (`createBridgeClientHeaderRail`), wired in `bridge-rpc-client.ts`, `bridge-client-inbound-frames.ts`, `bridge-client-notifications.ts` and `bridge-rpc-client-contract.ts`. Shell side: `mobile/src/mobile-web-shell/header-rail/use-shell-header-rail.tsx` (`useShellHeaderRail`, `usePublishedShellHeaderRail`), `host-bridge/bridge-host-rail-claims.ts` (`createBridgeHostRailClaims`; the claim is owner-checked, cleared on reload and resent on init), `bridge-host.ts`, `bridge-host-contract.ts`, `bridge-page-readers.ts`, `host-streams/bridge-host-notify.ts`, `native-capabilities/use-shell-native-verbs.ts`, `page-document/use-mobile-web-shell-bridge.ts`, `bridge-latest-callbacks.ts`, `MobileWebShellScreen.tsx`. Protocol: `bridge-envelope.ts`, `bridge-notify-envelope.ts`, `bridge-notify-grants.ts`, `page-lifecycle/bridge-app-resumed.ts`, `page-geometry/bridge-page-geometry.ts`, `page-geometry/page-fold-division.ts`.
- Capability `pageBarRail` (every route, optional grant): `bridge/native-capabilities/bridge-page-bar-rail.ts` defines `BRIDGE_PAGE_BAR_RAIL_GRANT = 'pageBarRail'`, notifies `page-bar-rail-claim` and `page-bar-rail-new-chat`, and has the icon allowlist `PAGE_BAR_RAIL_ICON_NAMES`. A button with another icon stays in the page bar. Presses come back on the `headerRailPress` frame with button `bar` and the button's `id`. The shell draws it with `header-rail/MobilePageBarRail.tsx` and `header-rail/page-bar-rail-icons.ts`.
- Both grants are added to `MOBILE_WEB_SHELL_GRANTS` in `mobile/src/mobile-web-shell/routing/page-route-policy.ts`. In `config/scripts/build/mobile-web-app/mobile-web-page-routes.mjs`, `headerRail` goes in the chat route's `optionalGrants` and `PAGE_BAR_RAIL_GRANT` is appended to every route's `optionalGrants`.
- Test harness: `mobile/src/test-support/rpc-recording/adapters/sessions/session-notes-mount-adapters.ts` was adjusted.

**Tests**: `mobile/src/components/nav-bar/page-bar-rail-claims.test.ts`.

**Commits**: `63b62c5073b` (Home menu in the column; open-portrait header in the clock strip; drawer fills beside the column; `topChromeSpaceAcross`), `b366be2ab3d` (chat and Home sub-pages; `headerRail` capability; strip header 8 pt lower), `9313da986b7` (every screen; `pageBarRail`; claim stack; leave guards; 16 pt lower; supersedes `home-page-rail.tsx`), `c615ac4f0e7` (stale onPress), `5c656efcfb0` (focus on the web shell stack), `8799c8161fa` (menu button first everywhere, tab count under it, stacking claims, detail-beside-list leaves the menu button to the list).

**Removals / upstream behaviour altered**: `host-sidebar-reveal.ts` is deleted. Stock bars no longer always own their buttons. Upstream screens built on `NavBar`/`SheetHeader` change behaviour on a closed Duo automatically through the hook context.

**Gotchas**: Do not use `IsFocusedContext` in code that also runs in the web shell; use `useScreenFocused`. Grants are optional, so a page on an older shell keeps its own bar. Never make these grants required, because the app and the bundle ship separately. The page-bar icon list is an allowlist on both sides. Adding an icon means editing `PAGE_BAR_RAIL_ICON_NAMES` and `page-bar-rail-icons.ts` together.

---

## 10. Bots vs Projects headers, Collapse all, bot chats leave Projects

**What**: In the computer page's workspace list, a stronger Bots header is divided from a single Projects header that folds every project at once. The fold uses the desktop's projects-section key, so it follows the desktop. A search always shows projects. The Home Projects page and the computer page get Collapse all / Expand all, saved like single folds and written in one batch. Every foldable section header is one full-width tap target at least 44 pt tall, and inner buttons (Bots "+") stay separate. Projects and workspace-list headers put Collapse all right after the title and "+" at the end. Bot chats and their workers are no longer grouped as a "Bots" project; they stay on the Bots page and in Recents.

**Why**: 862cd201fd4 ("The fold uses the desktop's projects-section key, so it follows the desktop"). PR #19 and PR #20 items 7, 8, 19.

**How**:

- `mobile/src/host-screen/workspace-list/host-projects-section.ts`: `withProjectsSection(projectSections, collapsedGroups, search)` prepends a header section keyed `PROJECTS_SECTION_GROUP_KEY` (from `src/shared/sidebar-list/sections/group-keys.ts`, shared with the desktop) and drops the projects when folded and not searching. `Section` (`mobile/src/worktree/workspace-list/workspace-list-types.ts`) gains `projectsHeader`.
- `host-section-header.tsx`, `host-workspace-list.tsx`, `use-host-list-sections.ts`, `mobile/src/bots/MobileBotsSectionHeader.tsx`, `mobile/src/components/list/ListGroup.tsx`, `section-header-styles.ts`.
- Fold all: `mobile/src/components/list/FoldAllButton.tsx`, `mobile/src/host-screen/workspace-list/use-host-fold-all.ts` (`useHostFoldAll`), `mobile/src/host-screen/view-settings/use-host-view-settings.ts` (batch write), `mobile/src/home/pages/use-project-list-collapsed.ts` (`useProjectListCollapsed` gains a set-many using `projectListGroupKey`), `host-screen-secondary-styles.ts`, `PageTitle.tsx`.
- `mobile/src/components/list/SectionIconButton.tsx` (header "+").
- Bot chats out of Projects: `mobile/src/agents/agent-list-model.ts` filters using `botChatWorkspaces` / `isBotChatRow` (`mobile/src/home/bots/bot-chat-workspaces.ts`), and `host-bot-worker-lines.ts` is extended.

**Tests**: None added.

**Commits**: `862cd201fd4`, `d9ca4d61c70`, `00ab7501601`.

**Removals / upstream behaviour altered**: Projects is no longer a flat list of project sections under the workspace list. The synthetic "Bots" project group is gone.

**Gotchas**: Folded state is stored where the desktop stores sidebar folds (the host's view settings), so a fold on the phone folds the desktop. That is intended.

---

## 11. Computer settings on the phone

**What**: Settings > Computers opens each paired computer's settings:

- Enable bots, and each bot's settings: projects, reports-to, memory sharing, agent rules, linked skills, plugins, editable SOUL.md and mute.
- Project bot settings and the default computer.
- MCP servers.
- AI accounts, with rename.
- Automations.
- Orca plugins, with the approval fingerprint shown before enabling.

Plugin writes need the owner's marked phone. The desktop refuses to relay owner-only methods from an unmarked phone. The computer page's ⋯ menu and the Home computer row's long-press offer Computer settings, but only on shells that have the screen.

**Why**: 745e3993286. `src/main/fork-pairing/phone-owner-gate.ts` header: plugin switches "can start code on the computer", and "a relayed owner-only command, which a windowless server takes as the owner's because it cannot tell who sent it". 1581bca6a9f: "gated on a shell grant so older apps do not show a dead link."

**How** (phone):

- Routes `mobile/app/computer-settings.tsx`, `computer-plugins.tsx`, `computer-projects.tsx`, registered in `mobile/app/_layout.tsx`.
- `mobile/src/settings/computer/`: `SettingsComputersSection.tsx` (in `settings-menu-screen.tsx`), `ComputerSettingsScreen.tsx`, `ComputerBotsSection.tsx`, `ComputerProjectsScreen.tsx`, `ComputerProjectSubPages.tsx`, `ComputerProjectBotsPage.tsx`, `ComputerPluginsScreen.tsx`, `ComputerPluginApproval.tsx`, `ComputerNotFound.tsx`, `computer-settings-operations.ts`, `use-computer-settings.ts`. Shared: `mobile/src/settings/use-settings-host-read.ts`, `SettingsReadPending.tsx`.
- Bot settings: `mobile/src/bots/fork-settings/` (`use-fork-bot-settings.ts`, `use-fork-bot-agent-settings.tsx`, `fork-bot-settings-operations.ts`, `use-fork-local-projects.ts`, `MobileForkBotProjectsPages.tsx`, `MobileForkBotSwitchPages.tsx`, `MobileForkBotMemorySharingPage.tsx`, `MobileForkSavedTextPage.tsx`), `soul-memory/MobileBotSoulEditPage.tsx`, `use-bot-mute-notifications.tsx`, `MobileBotPanel.tsx`, `MobileBotSettingsTab.tsx`.
- Accounts: `mobile/src/accounts/MobileManagedAccountSection.tsx`, `use-account-rename.tsx`, `MobileAccountsScreen.tsx`.
- Shell grant: `BRIDGE_COMPUTER_SETTINGS_GRANT = 'computerSettings'` in `bridge-frame-fields.ts` (in `BRIDGE_SHELL_GRANTS`). `mobile/src/host-screen/use-computer-settings-grant.ts` (native: true) and `.web.ts` (reads the grant), registered in `web-overrides.json`. Entry points are in `mobile/src/host-list-action-sheet-actions.ts` and `mobile/src/home/use-home-host-actions.tsx`.
- Return path: `mobile/src/mobile-web-shell/routing/native-stack-return.ts`. Item links: `mobile/src/session/mobile-session-item-target.ts`, `use-mobile-session-item-link.ts`.

**How** (desktop RPC dependencies, phone file -> desktop file):

| RPC method                                                                                                                                                                                                                                                                                                                                                        | Phone caller                                                                                       | Desktop                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plugins.list`, `plugins.setEnabled`, `plugins.setSystemEnabled`                                                                                                                                                                                                                                                                                                  | `ComputerPluginsScreen.tsx` / `computer-settings-operations.ts`                                    | `src/main/runtime/rpc/methods/plugins/plugins.ts`; the setters call `assertPhoneIsOwner(context, method)`; allowlisted in `runtime-rpc-mobile-paired-desktop-methods.ts`            |
| `plugins.getSystemEnabled` (new, `permission: 'workspace'`, `params: null`)                                                                                                                                                                                                                                                                                       | same                                                                                               | `plugins.ts`; catalog entry `'plugins.getSystemEnabled': null` in `src/shared/rpc-contract/rpc-params-catalog.generated.ts`                                                         |
| `ui.setWorkspaceNotificationMuted`                                                                                                                                                                                                                                                                                                                                | `mobile/src/host-screen/workspace-actions/use-workspace-notification-mutes.ts`                     | allowlisted in `runtime-rpc-mobile-paired-desktop-methods.ts` (the handler is in another area)                                                                                      |
| `bots.fork.claudePlugins`, `bots.fork.setBotAgentRules`, `setBotClaudePlugin`, `setBotCodexPlugins`, `setBotMemoryAgents`, `setBotMemorySharing`, `setBotProject`, `setBotReportsTo`, `setBotSkill`, `setDefaultComputer`, `setProjectBots`, `setProjectComputer`, `setProjectInstructions`, `setProjectLeader`, `setProjectMemorySharing`, `setProjectReportsTo` | `mobile/src/bots/fork-settings/fork-bot-settings-operations.ts`, `computer-settings-operations.ts` | allowlisted in `src/main/runtime/rpc/server/runtime-rpc-mobile-bot-methods.ts` (`MOBILE_BOT_RPC_METHODS`); handlers belong to areas 03/04                                           |
| `settings.get`, `settings.update`, `worktree.set`, `accounts.list`                                                                                                                                                                                                                                                                                                | settings screens                                                                                   | upstream                                                                                                                                                                            |
| any `FORK_GATED_RPC_METHODS` member relayed by a phone                                                                                                                                                                                                                                                                                                            | n/a                                                                                                | `src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts` calls `phoneRelayOwnerRefusal(request.method, socket.device.deviceId)` and replies `runtime_error` with the refusal |

- `src/main/fork-pairing/phone-owner-gate.ts`: `assertPhoneIsOwner(context, method)` returns early for non-`mobile` caller scopes. It throws `${FORK_OWNER_ONLY}: <method> is the owner's; use the Orca window, or mark this phone as yours there (Settings → Mobile).` when `scope.delegated === true` (a phone registered by a paired computer) or `!isOwnerRpcCaller(context.caller)`. `phoneRelayOwnerRefusal(method, deviceId)` returns null unless `FORK_GATED_RPC_METHODS` (`src/shared/fork-bots/fork-gated-methods`) has the method and `isOwnerRpcCaller({ kind: 'paired-device', deviceId })` is false.
- `src/shared/plugins/plugin-enabled-status.ts`: `isPluginEnabled` moved from the renderer's `plugin-status-presentation.ts` so the phone can share it. `PluginsSettingsSection.tsx` imports the new path.

**Tests**: `src/main/fork-pairing/phone-owner-gate.test.ts`.

**Commits**: `745e3993286`, `1581bca6a9f`.

**Removals / upstream behaviour altered**: Upstream `plugins.setEnabled` / `plugins.setSystemEnabled` accepted any `host-admin` caller. A non-owner phone is now refused. The websocket dispatcher refuses relayed owner-only methods from an unmarked phone.

**Gotchas**: `rpc-params-catalog.generated.ts` is generated, so regenerate it rather than hand-editing. The mobile RPC golden checksums (PR #9) must be refreshed when the allowlists change. Owner marking ("marked as yours") is area 05.

---

## 12. Bots panel from a chat

**What**: An open chat gets a Bots button (in the side column, or in the ⋯ menu where the bar has no room) that slides out the menu drawer listing only the bots. It reuses the Bots page's rows and notices, on native and in the web shell.

**Why**: PR #20 item 6 (owner feedback).

**How**: Rules: the drawer route reads its `panel` search param, and when it equals `MENU_BOTS_PANEL` (`'bots'`) it renders `MobileMenuBotsPanel` instead of the full menu. `MobileMenuBotsPanel({ data, topInset, bottomInset, onOpenBot, onBotOptions? })` shows Home's bot rows (`data.bots.rows`), the assistant frozen first as a sticky header (`useFrozenAssistantList`), grouped by computer when `spansComputers(rows)` is true. A tap calls `onOpenBot(row)`, which the drawer turns into `requestHomeMenuIntent({ kind: 'bot', row })` so Home starts a new chat with that bot; long-press opens bot options. With no rows it shows `homeBotsNotice(bots, t)`: `{ kind: 'waiting' }` (spinner) while no rows and `bots.awaiting`; `{ kind: 'empty', title, message }` when no rows, nothing listable and every unavailable computer shares one reason `off` or `update` (`update` becomes `{ kind: 'update', entries }`, "Bots need a newer version."; `off` names the one host, or its paired desktop for a server, or says "your computers" when several); otherwise `{ kind: 'lines', lines, updates }` with one line per `off` / `unreachable` computer (`bots.list.offEnd`, `bots.list.cantReach`) and distinct `update` entries by key. The Bots page and the panel share this function. `MobileSessionHeaderMoreMenu` adds a `bots` action (label `home.tabs.bots`) only when its `onOpenBots` prop is set, i.e. where the shell has a menu drawer; on a closed Duo the button lives in the side column instead. The button opens `MENU_BOTS_PANEL_HREF`.

Files: `mobile/src/home/menu/menu-drawer-panel.ts` (`MENU_BOTS_PANEL = 'bots'`, `MENU_BOTS_PANEL_HREF = '/menu?panel=bots'`), `mobile/src/home/menu/MobileMenuBotsPanel.tsx`, `MobileMenuDrawer.tsx` (reads `panel`), `mobile/src/home/pages/home-bots-notice.ts` (`homeBotsNotice`, pulled out of `MobileHomeBotsPage.tsx` for sharing), `MobileSessionHeaderMoreMenu.tsx`. In the web shell the `bots` button is added to `BRIDGE_HEADER_RAIL_BUTTONS` in `bridge-header-rail.ts` and handled in `use-session-header-rail.web.ts`.

**Tests**: None.

**Commits**: `ed3b8f7c098`.

Per-commit notes:

- `ed3b8f7c098`: adds `MobileMenuBotsPanel`, `menu-drawer-panel.ts` and `home-bots-notice.ts`, makes the drawer read `panel`, and adds the `bots` button to the chat's ⋯ menu and the web-shell header rail.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Requires §7 (drawer) and §9 (`headerRail`).

---

## 13. Chat sidebar places: Source control, Files and Checks replace the right dock

**What**: The chat sidebar lists the workspace's places: a bot's Items (in place of Source control on a bot's home), else Source control, then Files and Checks. Source control, Files and Checks open inside the sidebar in place of its list, with Back to the list. The separate right-hand dock column and its resizable width are gone. The "All workspaces on <host>" row leaves the chat sidebar.

**Why**: PR #20 items 15 and 16 (owner feedback). Reason beyond that not recorded.

**How**:

- `mobile/src/session/tabs/MobileSessionSidebarPlaces.tsx`: `MobileSessionSidebarPlaces({ controller, sidebar, onOpenPanel })`. Panels are typed `ActivePanel = 'sourceControl' | 'files' | 'pr' | null` (`mobile/src/session/session-panel-host.ts`). The PR state colours the Source control icon via `prStateIcon` / `prStateColor`.
- `mobile/src/session/tabs/MobileSessionSidebar.tsx` swaps the list for the panel.
- `mobile/src/session/lazy-session-panel-content.ts` (`LazySessionPanelContent`, a `React.lazy` import).
- `mobile/src/session/dock-close-as-back.ts`: `DockCloseAsBackContext` makes the panel's close read as Back and tells panels not to add the top inset again. It is consumed in `MobileSourceControlPanel.tsx`, `panel/MobileSourceControlHeader.tsx`, `review/pull-request/pr-tab-screen-frame.tsx`, `MobileFileExplorerPanel.tsx` and `mobile/app/h/[hostId]/pr/[worktreeId].tsx`.
- `MobileSessionContentRow.tsx`, `use-mobile-session-foundation.ts` and `use-mobile-session-panel-route-actions.tsx` lose the dock column wiring.

**Tests**: None.

**Commits**: `e9ffcc51437`.

**Removals / upstream behaviour altered**: Deleted upstream `mobile/src/session/SessionDockColumn.tsx` and `mobile/src/session/use-mobile-dock-resize.ts`. Removed from `mobile/src/storage/preferences.ts`: `DOCK_WIDTH_KEY = 'orca:hostDockWidth'`, `HOST_DOCK_MIN_WIDTH`/`MAX`/`DEFAULT`, `clampHostDockWidth`, `loadHostDockWidth` and the matching save. A stored `orca:hostDockWidth` is left orphaned on devices. `session-panel-host.ts` loses about 49 lines of dock sizing but keeps `SESSION_DOCK_MIN_MAIN_WIDTH` and `shouldShowSessionHeaderChecksAction`.

**Gotchas**: Upstream still evolves the dock files. When merging, drop upstream changes to the deleted files and port any panel fixes into the sidebar path.

---

## 14. Alerts show immediately while the app is open

**What**: While the app is open, an alert arriving on the live socket shows at once instead of waiting about a minute for provider push. The later push copy is dropped as already shown (on iOS it stays listed silently under the same identifier). The desktop notification stream is held per connection instead of by Home, so live alerts arrive on every route.

**Why**: PR #20 item 22 (owner feedback); "Background push timing needs the fork's own push gateway" (not verified).

**How**:

- `mobile/src/notifications/foreground-delivery/live-socket-alert.ts`: `watchSocketAlertResume()` (AppState watcher; frames read within `RESUME_BURST_MS = 1_000` of returning from background count as buffered, not live), `isLiveForegroundSocketAlert()` and `providerNotificationIdentifier(...)` (a sha256-based identifier shared with the provider copy).
- `mobile/src/notifications/foreground-delivery/push-receive.ts`: `claimForegroundPush` returns `'first' | 'repeat' | 'elsewhere'`. `claimSubject` dedupes a mirrored desktop's `[executionHost, id]` wrapper (`producerNotificationId`) against another host's copy within `SUBJECT_CLAIM_MS = 120_000`. `shouldShowList` stays true for an iOS `repeat`.
- `mobile/src/notifications/mobile-notifications.ts`: `recentNotifications` becomes module-level (shared across hosts). `present(event, live)` uses `isLiveForegroundSocketAlert()` for live frames.
- Hook point: `subscribeToDesktopNotifications(client, hostId)` moves from `mobile/src/home/use-mobile-home-host-connections.ts` to `mobile/src/transport/connection/host-entry-opener.ts` (`stopNotificationStream`, per connection).

**Tests**: `mobile/src/transport/connection/client-context.held-retry.test.tsx` (adjusted).

**Commits**: `8d718f8278e`.

Per-commit notes:

- `8d718f8278e`: adds `live-socket-alert.ts`, makes `claimForegroundPush` drop the later push copy, and moves the desktop notification subscription from Home's connections hook into `host-entry-opener.ts`.

**Removals / upstream behaviour altered**: Upstream subscribed to desktop notifications only while Home was mounted, and it showed socket alerts only when push was unavailable.

**Gotchas**: Without the fork's own push gateway, background push timing is unchanged (PR #20, "Not verified").

---

## 15. Mobile web bundle behaviour (cross-cutting)

**What**: The chat and other pages run as the mobile web bundle inside the phone's web shell. The app and the bundle ship separately (the bundle comes from the desktop), so every new native screen or capability a page relies on is advertised by the shell and checked by the page. Older shells keep the old behaviour.

**How**, the full set added by this area:

| Grant              | Kind                                          | Defined in                                           | Page check                                           | Fallback                        |
| ------------------ | --------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- | ------------------------------- |
| `menuDrawer`       | always-on shell grant (`BRIDGE_SHELL_GRANTS`) | `bridge/protocol/bridge-frame-fields.ts`             | `src/session/use-menu-drawer-grant.web.ts`           | chat keeps Back                 |
| `computerSettings` | always-on shell grant                         | same                                                 | `src/host-screen/use-computer-settings-grant.web.ts` | no Computer settings entry      |
| `headerRail`       | route-declared optional grant (chat route)    | `bridge/native-capabilities/bridge-header-rail.ts`   | `src/session/use-session-header-rail.web.ts`         | buttons stay in the page header |
| `pageBarRail`      | optional grant on every route                 | `bridge/native-capabilities/bridge-page-bar-rail.ts` | `nav-bar-rail-page.tsx`                              | buttons stay in the page bar    |

- Each `.web.ts` override is listed in `mobile/web-entry/web-overrides.json` with a `reason`, which is required by the web build.
- `config/scripts/build/mobile-web-app/mobile-web-page-routes.mjs` declares `headerRail` and `pageBarRail` in route `optionalGrants`. `mobile/src/mobile-web-shell/routing/page-route-policy.ts` lists both in `MOBILE_WEB_SHELL_GRANTS`.
- Bundle budgets were raised with owner approval: PR #19 added +19 KiB eager and moved the merged shared-chunk limit from 18 to 19 KiB (approved 2026-12-06); PR #20 added +15 KiB eager, to 408 KiB (approved 2026-12-06, `8e03bc84d6f`, measured at 13,000,284 bytes, in `verify-mobile-web-app-bundle.mjs`). Budget files are covered in area 15. The same commit's NavBar and BottomSearchBar changes are described in §21.

**Tests**: The web build verifier (`build:mobile-web` + verify), per the PRs.

**Commits**: Grants arrive in `c5ffc78b01b` (`menuDrawer`), `b366be2ab3d` (`headerRail`), `9313da986b7` (`pageBarRail`), `1581bca6a9f` (`computerSettings`) and `ed3b8f7c098` (`bots` button).

**Removals / upstream behaviour altered**: None beyond the above.

**Gotchas**: Never gate on a required grant: a page served by a newer desktop to an older app must still render.

---

## 16. The assistant's own settings, editable from the owner's phone

**What**: The four rows of the Personal assistant block (§3) open real pages on the phone instead of a read-only list. Always allow has five switches (send outside, shared work, delete, change another bot, schedule). What powers it picks the tool-free agent and runs a provider check. Quiet hours and limits sets the level and the numeric limits, each number on its own page, and has a "review chats now" action. Routines switches the brief, summary, triage and prep routines and their hours. Each change is written on the assistant's computer. A phone that is not marked as the owner's, a relayed phone or a host too old for the methods gets the row explaining why instead of a working switch.

**Why**: `bd1734a1fc8`: "Always allow, What powers it, Quiet hours and limits and Routines now work on the phone through new bots.fork assistant methods. Only the desktop window or the owner marked, directly paired phone may call them".

**How**:

- `mobile/src/bots/assistant-settings/assistant-settings-operations.ts`: zod schema for the settings (`PhoneAssistantSettings`, `PhoneAssistantLimits`, `PhoneProviderCheck`). `readAssistantSettings` calls `bots.fork.assistantSettings` and treats `isMobileMethodUnavailableError` as "host too old". `sendAssistantSetting` sends one of `bots.fork.setAssistantAlwaysAllow`, `setAssistantToolFreeAgent`, `setAssistantLimits`, `setAssistantRoutines`, `setAssistantFollowUps` (type `AssistantSettingChange`). `runAssistantProviderCheck` calls `bots.fork.checkAssistantProvider`, and `runAssistantReviewNow` calls `bots.fork.reviewAssistantChatsNow`. All are built with `defineRpcOperation` / `bindDeferredRpcOperation`.
- `use-mobile-assistant-settings.tsx`: `useMobileAssistantSettings(...)` returns a `SettingsFeature` plus `isAssistant`. It holds the read, the save (`AssistantSettingSave`, which answers whether the computer took the change) and the provider-check run, so leaving a page loses neither. Every page takes `AssistantSettingsPageProps` (`client`, `settings`, `save`, `locked`, `banner`, `onBack`, `showToast`, `providerCheck`).
- Pages: `MobileAssistantAlwaysAllowPage`, `MobileAssistantPowersPage`, `MobileAssistantLimitsPage` (uses `MobileAssistantNumberPage` for each number), `MobileAssistantRoutinesPage`.
- `assistant-settings-copy.ts`: `ALWAYS_ALLOW_KINDS`, `GATHER_ROUTINES`, `ROUTINE_DEFAULT_HOURS`, `alwaysAllowOnCount`, `routinesOnCount`, `alwaysAllowCopy`, `routineLabel`, `levelLabel`, `splitNarrowing`.
- Hook point: `mobile/src/bots/MobileBotSettingsRoot.tsx` gains the root pages `assistant-always`, `assistant-powers`, `assistant-limits` and `assistant-routines`, and `MobileBotSettingsTab.tsx` wires the feature in.
- Desktop dependency (area 08 §11): the methods are on `MOBILE_BOT_RPC_METHODS` in `src/main/runtime/rpc/server/runtime-rpc-mobile-bot-methods.ts` and gated by `assertAssistantOwnSettingsCaller` in `src/main/fork-assistant/assistant-own-settings-gate.ts`.

**Tests**: Phone: none. Desktop: `assistant-own-settings-gate.test.ts` (area 08).

**Commits**: `bd1734a1fc8` (listed under area 08; phone half described here).

**Removals / upstream behaviour altered**: The read-only list from `a390a81d871` (§3) becomes navigable rows.

**Gotchas**: The phone must cope with a host that lacks the methods: an unavailable-method error is "host too old", not a failure.

---

## 17. Home lists main chats only; bot rows start a new chat; Projects groups fold

**What**: Recents, All chats and the menu search leave out worker chats, so only main (coordinator) chats are listed. Tapping a bot on Home, in the drawer or on a computer's page starts a new blank chat with that bot instead of opening its Home Chat. Needs me still opens the chat that waits. On the Home Projects page each group collapses and expands, remembered per grouping.

**Why**: `a038db99b92` commit message. The worker rule needs "a durable worker flag the host now sets on agent rows (read-only lookups; owned worker terminals only)".

**How**:

- `mobile/src/home/menu/recent-chats.ts`: `recentChatRows(input, query)` builds the agent list with `showWorkers: false` and then drops rows where `isWorkerAgent(row.entry.agent)` (`mobile/src/agents/agent-list-rows.ts`) is true, newest first. `needs-me.ts` uses the same rule.
- Bot rows start chats: `mobile/src/bots/use-start-bot-chat.ts` (`useStartBotChat`, which calls `botSessionStart` from `bot-sheet-operations.ts`, RPC `bots.session.start`), `mobile/src/home/bots/use-start-home-bot-chat.ts` (`useStartHomeBotChat`), `use-home-bot-open.ts` (`useHomeBotOpen`), `mobile/src/host-screen/workspace-list/use-host-bot-new-chat.ts` (`useHostBotNewChat`), wired into `host-workspace-list.tsx`, `MobileHomeMenuPageContent.tsx` and `WorktreeListRow.tsx`. `use-new-chat.ts` was slimmed to reuse them.
- Projects folds: `mobile/src/agents/agent-list-preferences.ts` (`projectListGroupKey(groupBy, sectionKey)`, `loadProjectListCollapsed`, `saveProjectListCollapsed`) and `mobile/src/home/pages/use-project-list-collapsed.ts` (`useProjectListCollapsed(groupBy, searching)`), used by `MobileHomeProjectsPage.tsx` and `MobileHomeSectionHeading.tsx`. `d9ca4d61c70` (§10) later added collapse-all on top of these.
- Host half (area 10): the optional `worker?: true` on the worktree agent row contract in `src/shared/worktree/catalog/runtime-worktree-contracts.ts`, set by `runtime-worktree-agent-rows.ts` / `runtime-worktree-worker-record.ts`. See area 10 for that part.

**Tests**: `mobile/src/home/menu/recent-chats.test.ts`. Host side: `structured-worker-identity-read.test.ts` (area 10).

**Commits**: `a038db99b92`.

**Removals / upstream behaviour altered**: A bot tap no longer opens its Home Chat (in Recents and lists). Workers no longer appear as their own rows in Recents.

**Gotchas**: Old hosts omit `worker`, so their workers can still list. `def910903f2` (§18) extends the "always a new chat" rule to Needs me and the desktop.

---

## 18. Bot long-press options; every bot entry starts a new chat

**What**: Long-pressing a bot on the phone (Bots page, Needs me, search, the computer page) opens a sheet with New chat, Open Home Chat, Items, Settings, Mute and Pause. It is routed to the bot's computer, and its actions are greyed out while that computer is offline. Rename and Delete stay in Settings. The Needs me bot row now also starts a new blank chat instead of opening the Home Chat.

**Why**: `def910903f2` commit message. Reason for dropping Home Chat as the default not recorded beyond that.

**How**:

- `mobile/src/bots/MobileBotOptionsSheet.tsx`: `MobileBotOptionsSheet`, types `BotOptionsTarget` and `BotHomeOpener`. Mute uses `useWorkspaceNotificationMutes` (RPC `ui.setWorkspaceNotificationMuted`, §11). Items opens over the bot's home via `mobileSessionBotItemsTarget()` (`mobile/src/session/mobile-session-item-target.ts`).
- Openers: `mobile/src/home/bots/use-home-bot-options.tsx` (`useHomeBotOptions`) and `mobile/src/host-screen/workspace-list/use-host-bot-options.tsx` (`useHostBotOptions`). `mobile/src/components/list/long-press-accessibility.ts` (`longPressAccessibility(onLongPress, label)`) gives the rows a screen-reader action.
- Changed: `MobileHomeBotRow.tsx`, `MobileHomeFrozenAssistant.tsx`, `MobileHomeNeedsMePage.tsx`, `MobileHomeBotsPage.tsx` (update rows split into `MobileHomeBotsUpdateRows.tsx`), `host-bots-read.ts`, `use-start-bot-chat.ts`, `use-mobile-session-bot.tsx`, `use-mobile-session-item-link.ts`.
- Desktop half (area 02): the sidebar assistant row, collapsed preview, command palette and group member list also start a new chat.

**Tests**: None added.

**Commits**: `def910903f2` (listed under area 02; phone half described here).

**Removals / upstream behaviour altered**: Needs me's bot row no longer opens the Home Chat.

**Gotchas**: None recorded.

---

## 19. New chat panel starts a chat through `bots.session.start`

**What**: The first version of the menu's New chat (superseded in look by §6): its choices open just above the menu's bar, with a bot (the assistant picked) and an agent (the bot's own first). Settings becomes Cancel and New chat becomes Start chat in the same place, so a second tap starts an assistant chat. Start chat asks the bot's computer for a new chat and opens it. New workspace hands off to the existing New workspace screen.

**Why**: `5947defbca1` commit message.

**How**: Rules of `useNewChat(data)` as on `main` (its start path was later moved into shared hooks, §17): state `open`, `pickedKey`, `agentPick { botKey, agent }`, `choices { botKey, agents }`, `starting` plus a `startingRef` so two taps in one frame start one chat. Offered bots are `data.bots.rows` with `kind === 'bot'`, `offline !== true` and `hostStates[pairedHostId] === 'connected'`. The pick is the row with `pickedKey`, else the assistant, else the first. `show()` fixes the default (assistant, else first) and clears the agent pick, so a re-sort while open cannot swap it. The agent defaults to the bot's own `bot.agent` (if `isBotAgent`); while open, an effect reads `readBotAgentChoices` from the bot's place client (`botPlaceClient(paired client, { pairedHostId, executionHost })`) and lists the bot's own agent first, then the rest. `hide()` does nothing while a start is running. `start()` returns if no pick or already starting, then calls the bot start with `agent` only when it differs from the bot's own (the host defaults to its own agent) and closes on `onStarted`. Returned shape: `{ open, show, hide, bots, picked, pickBot, agent, agents, pickAgent, starting, start }` (`NewChatState`). While `open`, `MobileHomeMenuBar` swaps Settings for Cancel (`hide`) and New chat for Start chat (`start`). In the first version the start called `bots.session.start` directly.

Files: `mobile/src/home/new-chat/MobileNewChatPanel.tsx` and `use-new-chat.ts` created here, `MobileHomeMenuBar.tsx` swaps its buttons while the panel is open, and `MobileHomeScreen.tsx` hosts it. The start call is the upstream RPC `bots.session.start` (today through `botSessionStart` in `mobile/src/bots/bot-sheet-operations.ts`, reached from `useStartBotChat`, §17).

**Tests**: None.

Per-commit notes:

- `5947defbca1`: creates `MobileNewChatPanel.tsx` and `use-new-chat.ts`, swaps the menu bar's Settings and New chat for Cancel and Start chat, and starts the chat through `bots.session.start`.

**Commits**: `5947defbca1`. Restyled by `787c0dd03fb` and `af45c5c71d1` (§6); start path moved into shared hooks by `a038db99b92` (§17).

**Removals / upstream behaviour altered**: None beyond §5.

**Gotchas**: Apply before §6, which rewrites the same two files.

---

## 20. Switch provider: provider icon tabs, virtualized model search, full-height sheets

**What**: Switch provider lists only installed providers, as icon tabs. Below them is a search over the selected provider's models in a virtualized list. Switch provider and Handoff to bot open at full height as pages. Handoff lists bots in one group, and Android Back returns to the previous page.

**Why**: `db9efe7bf23` commit message. Reason not recorded beyond it.

**How**:

- `mobile/src/fork-bots/MobileSwitchProviderBody.tsx`: `SwitchProviderBody`, an RN `FlatList` of models under segmented icon tabs (`MobileSegmentedControl.tsx` gains icon support). A landscape phone scrolls the tabs.
- `MobileForkChatActionBodies.tsx` loses the old list. `MobileChatSessionActionsSheet.tsx` drives the pages and Back. `host-screen-overlays.tsx` and `MobileNativeChatSessionOptionPickers.tsx` open it.
- Full height: `mobile/src/components/bottom-drawer/BottomDrawer.tsx` and `mounted-bottom-drawer.tsx` (`MountedBottomDrawer`, `MountedBottomDrawerProps`) take a full-height option.

**Tests**: None.

**Commits**: `db9efe7bf23`. Builds on §4 (`f5a1d0afcf0`, `eb55751e3b2`) and `ead92ecf08d` (other area).

**Removals / upstream behaviour altered**: `BottomDrawer` is an upstream component, and the full-height option is new on it.

**Gotchas**: None recorded.

---

## 21. Empty top bars collapse; bottom search bar keyboard

**What**: A top bar with no visible buttons and no title of its own folds to a small gap, so list rows start higher. The bottom search bar reacts only to its own keyboard, not to a keyboard opened by another field.

**Why**: `8e03bc84d6f`, owner item 20. Reason not recorded beyond it.

**How**: `mobile/src/components/nav-bar/NavBar.tsx` (the empty-bar branch, commented "only a gap stays, so rows start higher"), `mobile/src/components/nav-bar/BottomSearchBar.tsx` (keyboard handling through `useKeyboardOcclusion`). The budget part of the same commit is in §15.

**Tests**: None.

**Commits**: `8e03bc84d6f`.

**Removals / upstream behaviour altered**: Upstream `NavBar` always kept its full height.

**Gotchas**: Interacts with the side column (§9): on a closed Duo, a bar whose buttons moved to the column is the common empty case.

---

## 22. Status rows on the phone: icon-only status, worker rows, drawer agent rows

**What**: Done, Working, Resolve and Needs you show as their icons alone (green check, dashed ring and so on) on phone rows, with the word kept as the screen-reader label. Rows that printed "Needs you" or "Failed" beside the same icon drop the word. The workspace drawer's (chat sidebar's) agent rows match the lists: right-aligned status, Finish (since removed, §2) and the green unread dot.

**Why**: `8322182ab96` and `cd33f5c11a0` commit messages. `1e890f7554f`: "The badge added in bff026dadf7 imports CircleDashed and TriangleAlert, which the mock lacked."

**How**:

- `mobile/src/fork-bots/MobileChatConditionBadge.tsx`: icon-only badge with `accessibilityLabel` from `mobileChatConditionLabel`. `mobile/src/bots/MobileBotWorkerRow.tsx` and `mobile/src/agents/MobileAgentListRows.tsx` drop the printed word. Desktop half (`ChatConditionBadge.tsx`, `BotChatTreeWorkerRow.tsx`) is in area 08.
- Drawer rows: `mobile/src/session/tabs/MobileSessionSidebarRow.tsx` (leading unread dot, right side with state), `MobileSessionSidebarTabs.tsx`, `MobileSessionSidebar.tsx`.
- Test fix: `mobile/src/bots/MobileBotChatRows.test.tsx` adds `CircleDashed` and `TriangleAlert` to its lucide mock.

**Tests**: `mobile/src/bots/MobileBotChatRows.test.tsx`.

**Commits**: `cd33f5c11a0` (drawer rows), `1e890f7554f` (test mock), `8322182ab96` (icon-only; listed under area 08, phone half described here).

**Removals / upstream behaviour altered**: None beyond §2.

**Gotchas**: Any test that renders a row with the badge must mock every lucide icon the badge imports.

---

## 23. Main chat status from its workers, Get status, and suggested replies on the phone

**What**: A coordinator chat shows Working (or Needs You when a worker waits) until all its workers and subagents finish. This applies on phone agent rows, bot rows, Recents, All chats, search and the chat sidebar. Recents shows status icons and lists the 10 newest main chats. The chat's model sheet gains Get status above Switch provider. It sends a status check as the person's own message (naming the chat's goal if it has one) through the chat's send, queued or steered like a typed message. It never takes the draft's images, files or skills. A refusal shows a toast and never lands in the composer, and worker chats never offer it. Separately, when the computer has Suggest next message on, an empty composer is filled once with Orca's suggested reply, with a "Suggested reply" line and Clear. The switch and its model are set per computer in Settings > Computers > a computer > Chat, linked from Settings > Chat.

**Why**: `03536431957`, `e2f7d99fb1e`, `633637ad771` commit messages. Suggested replies: `3f9a7b6d5d4` and its review fix `643ced5a836` ("Each computer writes the suggestions for its own chats, so the switch lives on it", comment in `native-chat-settings-screen.tsx`).

**How**:

- Status: `mobile/src/agents/agent-row-chat-condition.ts` (`agentRowChatCondition(agent, rows, now)`, using `chatConditionWithChildWork` and `classifyAgentDotCondition` from `src/shared/fork-bots/chat-condition-status.ts` and `agentRowsChildWork` / `listedChildWork` / `mergeChatChildWork` from `src/shared/fork-bots/chat-child-work.ts`). Also `mobile-bot-row-condition.ts`, `mobile-fork-chat-context.tsx`, `MobileHomeRecentChats.tsx` (`RECENT_CHATS_SHOWN = 10`), `MobileHomeMenuSearchResults.tsx`, `mobile-session-last-tabs.ts`, `use-mobile-session-tab-summaries.ts`, `WorktreeAgentRow.tsx`. The host's verdict comes over `runtime-mobile-session-tab-contracts.ts` (area 08 §12).
- Get status: `mobile/src/fork-bots/fork-chat-status-prompt.ts` (`forkChatStatusPrompt(t, goal)`, catalog `fork.getStatus.prompt` / `fork.getStatus.goal`; `sendForkChatStatusCheck(send, t, goal)` sends with its own empty `queued` inputs). It is shown in `MobileChatSessionActionsSheet.tsx` (`fork.getStatus.menuItem`) and wired in `MobileNativeChatComposerModeRow.tsx` (`getStatus`, toast `fork.getStatus.failed`, hidden when `workerChat`), `MobileNativeChatComposer.tsx` and `MobileNativeChatSessionOptionPickers.tsx`.
- Suggested replies: `mobile/src/session/native-chat/agent-session/mobile-structured-subscribe-asks.ts` (`mobileStructuredSubscribeAsks(client)` checks the host's advertised `AGENT_SESSION_SUGGESTED_REPLIES_RUNTIME_CAPABILITY` and text-append capabilities before the stream opens). `composer/suggested-replies/mobile-suggested-reply-store.ts` is a module store of offers keyed by session (`MAX_OFFERS = 64`; only `origin === 'orca'` suggestions; `usePublishMobileSuggestedReply`, `useMobileSuggestedReply`). `use-mobile-suggested-reply-prefill.ts` (`useMobileSuggestedReplyPrefill`) fills an empty box and takes back only untouched text, and `MobileSuggestedReplyHint.tsx` shows the line with Clear. Wired into `MobileNativeChatDraftComposer.tsx`, `use-mobile-structured-agent-state.ts`, `mobile-native-chat-draft-store.ts` (an untouched suggestion is never saved as a draft) and `mobile-native-chat-in-flight-sends.ts`.
- Chat settings: `mobile/src/settings/computer/ComputerChatSection.tsx` (`ComputerChatSection`, rendered in `ComputerSettingsScreen.tsx`) and `computer-chat-settings-operations.ts` (`computerChatSuggestionsRead` over `settings.get`, `computerChatSuggestionsWrite` over `settings.update`; host settings `nativeChatSuggestNextMessage` and `nativeChatSuggestionModel`; `disabledTuiAgents` limits the picker). `null` means the computer is too old. `native-chat-settings-screen.tsx` links to it, and `SettingsComputersSection.tsx` is adjusted.

**Tests**: Phone: none. Desktop: `chat-condition-status.test.ts`, `agent-list-verdict-tracker.test.ts` (area 08).

**Commits**: `03536431957` (main chat status, Recents), `e2f7d99fb1e` (Get status), `633637ad771` (Get status sends only its own text; fixes `e2f7d99fb1e`), `3f9a7b6d5d4` and `643ced5a836` (suggested replies). All are listed under area 08; phone halves described here.

**Removals / upstream behaviour altered**: None on the phone. The suggestion setting is off by default.

**Gotchas**: Get status must not use the draft send path: `633637ad771` fixed a version that took the draft's chips and dropped refusals into the composer.

---

## 24. Chat options on long-press, animated status, and Copy / Edit / Retry on the phone

**What**: Long-pressing a chat row anywhere on the phone (Home, Recents, search, the drawer, All chats, workspace lists, the chat sidebar) opens its options: Get status, Chat options, Switch provider, Handoff, Finalize and more. They are routed to the computer the chat runs on. Working rings and the status badge spin on native and in the web shell, and honour Reduce Motion. The chat's status sits in the footer line instead of the composer. After a provider switch, the new record shows the earlier records' messages above a "Changed to ..." divider. Messages get Copy, and the latest reply gets Retry. Edit goes back and resends: in place where the agent can rewind (Claude, Codex), else in a new record of the same agent, with the message and the old draft placed in the new composer.

**Why**: `b66098a5f5a` (owner items 3, 5), `25e5bb76341` (items 1, 14; CSS keyframes "so WebKit resumes them"), `4edcfec3fc8` (items 11, 12).

**How**:

- Options sheet: `mobile/src/fork-bots/use-chat-options-sheet.tsx` (`useChatOptionsSheet`, `ChatOptionsTarget`, `asChatOptionsTarget`; it builds on `forkChatMenuActions` / `chatPanelActions` from `fork-chat-menu-actions.ts`) replaces the deleted `use-finalize-chat-sheet.tsx`. In the drawer, `mobile/src/home/menu/use-menu-drawer-option-sheets.tsx` (`useMenuDrawerOptionSheets`) hands the sheet's picks through `home-menu-bridge.ts`. Also `use-agent-list-row-actions.tsx`, `MobileBotChatRows.tsx`, `use-home-bot-options.tsx`, `recent-chats.ts`, `MobileSessionSidebarTabs.tsx`, `mobile-worker-auto-close.ts` (`isMobileWorkerChat`, `useMobileWorkerChat`), `bottom-drawer-modal-host.tsx`, `mobile-session-item-target.ts`, `use-mobile-native-chat-picker-presentation.ts` (now under `session/native-chat/input/session-options/`), `WorktreeAgentRow.tsx`, `WorktreeListRow.tsx`.
- Motion: `mobile/src/components/motion/use-working-motion.web.ts` (`useWorkingRingRotation`, `useWorkingPulse`, `useWorkingSweep`, CSS keyframes) with the keyframes added to `config/scripts/build/mobile-web-app/mobile-web-app-page-styles.mjs`. `LoadingSpinner.tsx`, `MobileChatConditionBadge.tsx`, `MobileSlackMirrorItem.tsx`. The status moves to `mobile/src/fork-bots/MobileChatProjectFooter.tsx` out of `MobileNativeChatComposerModeRow.tsx`.
- Continuity: `mobile/src/session/native-chat/MobileNativeChatChainedOverlay.tsx` wraps the chat overlay (used from `MobileSessionActiveContent.tsx`). `transcript/message-actions/use-mobile-native-chat-chain.ts` (`useMobileNativeChatChain`, `MobileNativeChatRedoContext`, `placeMobileChatMove`) reads earlier records with RPC `bots.fork.readChatEarlier` and goes back with `bots.fork.rewindChat`, using `chatAgentGoesBackInPlace`, `chatRowResendText`, `latestChatReplyId` from `src/shared/fork-bots/fork-chat-redo.ts`. `MobileNativeChatResponseActions.tsx` (Copy via `MobileSourceCopyButton`, Retry `fork.messageActions.retry`), `MobileNativeChatRewindButton.tsx`, `MobileNativeChatMessageMeta.tsx`, `MobileBotGroupTurns.tsx`. Both methods are on `MOBILE_BOT_RPC_METHODS`, and the host side is in area 08 §18.

**Tests**: `mobile/src/bots/MobileBotChatRows.test.tsx` (adjusted). Desktop: `fork-chat-seed-turn.test.ts` (area 08).

**Commits**: `b66098a5f5a`, `25e5bb76341`, `4edcfec3fc8` (all listed under area 08; phone halves described here).

**Removals / upstream behaviour altered**: `use-finalize-chat-sheet.tsx` (fork file from §7) is deleted. The status chip leaves the composer row.

**Gotchas**: Only one go-back at a time, and none while the chat works or an in-place rewind settles (comment in `use-mobile-native-chat-chain.ts`). The web-shell animation needs the page-styles keyframes, or rings stop after WebKit suspends JS animation.

---

## 25. UI density on the phone

**What**: Settings > Appearance and Settings > Chat get a Compact / Normal / Comfortable density control. It scales row padding, gaps and row heights in lists, settings and chats while text keeps its size. It is saved per device, follows into the mobile web shell, and applies before the first render.

**Why**: `194f96e74a4`, owner item 17.

**How**:

- `mobile/src/theme/mobile-density-scale.ts`: `MobileDensity = 'compact' | 'normal' | 'comfortable'`, storage key `MOBILE_DENSITY_KEY = 'orca:uiDensity'`, scale 0.75 / 1 / 1.25, row steps -8 / 0 / +8 pt. Exports `parseMobileDensity`, `getMobileDensity`, `applyMobileDensity`, `subscribeMobileDensity`, `buildAtDensity`, `dense(base)` (vertical padding and gaps) and `denseRow(base)` (row min height, never under the 44 pt touch target).
- `mobile/src/theme/mobile-density.ts`: `startMobileDensity()` reads AsyncStorage (awaited with appearance and language in `mobile/app/_layout.tsx`, so the splash covers the first frame). `setMobileDensity()` persists through the mirrored-storage queue (normal stores `null`). A pick made in an open chat page comes back via `subscribeMirroredKey`.
- `mobile/src/theme/themed-styles.ts` rebuilds style factories per density. Consumers: `ListRow.tsx`, `home-list-styles.ts`, `menu-list-styles.ts`, `MobileAgentListRows.tsx`, `MobileBotHomeRow.tsx`, `MobileSessionSidebarRow.tsx`, `worktree-list-row-styles.ts`.
- `mobile/src/settings/mobile-density-control.tsx` (`MobileDensityRow`) is placed in `appearance-settings-screen.tsx` and `native-chat-settings-screen.tsx`, with footer `settings.density.footer`. `MobileSessionTextSizeSheet.tsx` is touched.
- Web shell: `mobile/src/mobile-web-shell/page-storage/page-storage-keys.ts` lists `orca:uiDensity`, and `mobile/web-entry/index.tsx` applies it from the shell session's storage before the first render and on every `onStorageUpdate`.
- The desktop's `uiDensity` setting (`src/shared/app-lifecycle/appearance/ui-density.ts`) is separate and described in area 08 §19. The phone's density is per device and is not read from the computer.

**Tests**: None.

**Commits**: `194f96e74a4` (listed under area 08; phone half described here).

**Removals / upstream behaviour altered**: Upstream list styles used fixed paddings. They now go through `dense` / `denseRow`.

**Gotchas**: Style factories must call `dense` / `denseRow` inside `themedStyleSheet` factories, which `buildAtDensity` rebuilds. Module-level constants will not follow a density change.

---

## Coverage

53 of 53 commits referenced (checked by script against the Appendix A rows for this section; `check-prose-coverage.py` reports none NOT-DESCRIBED for area 09). The five SHAs the earlier draft lacked (`cd33f5c11a0`, `1e890f7554f`, `5947defbca1`, `db9efe7bf23`, `8e03bc84d6f`) and `a038db99b92` (earlier mentioned only in passing) now each have prose in §17-§22. §16, §18 and §22-§25 also describe the phone halves of commits listed under other areas: `bd1734a1fc8`, `194f96e74a4`, `03536431957`, `e2f7d99fb1e`, `633637ad771`, `3f9a7b6d5d4`, `643ced5a836`, `b66098a5f5a`, `25e5bb76341` and `4edcfec3fc8` (area 08), `def910903f2` (area 02) and `8322182ab96` (area 08).

## Unverified

- The task brief attributed suggested replies to `03536431957` / `e2f7d99fb1e` / `633637ad771`. `git log` on `main` shows the `suggested-replies/*` files, `ComputerChatSection.tsx` and `mobile-structured-subscribe-asks.ts` come from `3f9a7b6d5d4` and `643ced5a836` instead, so §23 cites those.
- PR numbers for §16-§25 were taken from area 08's summary (PR #19, #20), not checked with `gh`.
- `adeb26c56e8` is an upstream author's commit (PR #54977) that is not an ancestor of the pinned `upstream/main`. How it reached `main` (cherry-pick or later upstream merge) was not checked.

- Behaviour on a real iPhone Duo, iPhone or tablet. The PRs state that these were not device-tested (Android emulator only).
- The handlers for the `bots.fork.set*` settings methods and `ui.setWorkspaceNotificationMuted` were not read here. Only their allowlist entries were checked; the handlers are documented in other areas.
