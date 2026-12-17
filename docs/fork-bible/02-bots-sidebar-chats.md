# 02. Bots sidebar and chats

This area reshapes how bot chats appear in the left sidebar and how they are started. A bot chat can be filed under one project (by menu or drag), and filed chats are listed under that project's header. Bot rows become one line with their chats hanging off a guide line. Chats are listed newest first with a cap, bots start folded, and unread state is clearer: a chat title is bold only while it is unread, bots and projects show a blue unread count, and the green "done" dot clears once the chat is read. The Home chat stops being special in the sidebar (no "Home" name, no pin, no house glyph). Clicking a bot row starts a new chat. A handoff or question from another bot opens a new chat instead of landing in Home. The upstream "Hand off" and "Hand to bot…" entry points are switched off because handovers now happen inside chats through orchestration. A chat whose child agents are still running stays "working" and cannot be cleared. Everything here relies on the fork store (`src/main/fork-store/fork-store.ts`, `getActiveForkStore` / `getActiveForkStoreFor`), which another area covers. The project-computer check (B20/B21) and project rooms (B31) are in area 03.

Item ids in commit subjects: B01-B13 and B17-B19. Most of this work landed through PR #3 ("Integrate Bots workspaces and controls"). The commits cite "plan" and "decision" numbers from a planning document that is not in the repo (see Unverified).

---

## 1. A chat stays working while its agents run [B01]

**What**: In the Agents list, a chat whose own pane has finished shows as working while any agent it started, at any depth, is still running. This verdict is also mirrored to the phone. Desktop "clear" actions skip such a chat. The chat's icon in the bot sidebar spins, and its label reads "Agents running".

**Why**: "A chat's status and clear check looked only at the chat's own pane." (commit message)

**How**:

- `src/renderer/src/components/activity/threads/activity-thread-child-agent.ts`: new `panesWithRunningChildAgents(runningPanes, parentByChild)` and `busyParentPaneKeys(threads)`. The second is memoised per threads array through a `WeakMap`. Together they walk child-to-parent lineage and return every ancestor pane that has a running descendant.
- `src/renderer/src/components/activity/paired-clients/agent-list-verdict-tracker.ts`: as added by B01, kept a `runningPanes` set and `refreshBusyPanes`, and `busyVerdict(verdict)` rewrote a finished verdict (`FINISHED_STATUSES`) to busy for parents that are still busy. This is what the phone receives. These were later moved by `03536431957` (area 08, section 12): the running-pane tracking now lives in `agent-list-busy-parents.ts`, and on `main` the signature is `busyVerdict(verdict, childNeedsYou)`.
- `src/renderer/src/components/activity/thread-list/activity-clear-completed.ts`: `canClearActivityThread(...)` refuses busy parents. The callers are `activity-thread-context-menu.tsx`, `activity-thread-virtual-row.tsx` and `use-activity-thread-action-bindings.ts`.
- `src/renderer/src/components/bots/BotChatOriginIcon.tsx`: spins and shows `fork.bots.chats.agentsRunning` ("Agents running"; the key is in `src/renderer/src/i18n/fork-en.json`).

**Tests**: `src/renderer/src/components/activity/paired-clients/agent-list-verdict-tracker.test.ts` (new).

**Commits**: `588f7880c01`.

Per-commit notes:

- `588f7880c01`: adds the child-agent lineage helpers, the busy-parent verdict rewrite in the verdict tracker, the busy-parent refusal in `canClearActivityThread`, and the spinning "Agents running" origin icon.

**Removals / upstream behaviour altered**: The upstream Agents-list verdict and the clear actions now consider descendants, not only the chat's own pane.

**Gotchas**: The activity components are upstream files that change often. Keep the fork logic in the helper functions and keep the call-site edits to one line each.

---

## 2. File a bot chat under a project (menu) [B02]

**What**: A bot chat's row menu gains "Move to project", which lists the local projects, and "Remove from project". A chat belongs to at most one project. The menu is not offered for the Home chat or for bots on other computers. A move is refused when the project's bots do not run on this computer (its computer setting, area 03), and the refusal reason is shown as a toast.

**Why**: Organising bot chats by project ("Bot work needs a project home", PR #3). The later fix a3b8966415d made the menu and drag paths apply the same rule as `orca bot file`.

**How**:

- Store: fork-store kind `bot-chat-project`, keyed by chat id (the `/clear` root), with value `{ botId, filedAt }` and `projectId` set on the record. Code: `src/main/fork-bots/bot-chat-projects.ts`:
  - `isLocalProject(catalog, projectId)`: true when a `ProjectHostSetup` exists with `hostId === LOCAL_EXECUTION_HOST_ID`.
  - `listBotChatProjects`, `listBotChatProjectsFromStore`, `readBotChatProject`.
  - `setBotChatProject(catalog, {chatId, botId, projectId|null})`: deletes on `null`, otherwise throws `project_not_on_this_computer` for a non-local project, then calls `notifyForkBotsChanged()`.
  - `fileBotChatByHand(...)`: adds a `projectBotsRunHere` check and throws `project_not_on_this_computer: ...` with a sentence.
- Shared types: `src/shared/fork-bots/bot-chat-project-types.ts` (`BotChatProjectFiling`, `SetBotChatProjectArgs`, `BotChatPane`).
- IPC (lazy group): `src/main/ipc/fork-bots/bot-chat-project-channels.ts` lists the `FORK_BOTS_IPC_CHANNELS` (`forkBots:listChatProjects` and `forkBots:setChatProject` first; the other channels belong to later items). Handlers are in `src/main/ipc/fork-bots/bot-chat-project-handlers.ts` (`registerForkBotsHandlers`, with a zod `SetArgs` schema). `registerForkBotsHandlers` also broadcasts `forkBots:changed` to every window on `onForkBotsChanged`. Hook point: `src/main/ipc/register-core-handlers/lazy-rare-ipc-handlers.ts` registers the channel list and dynamically imports the handlers.
- Preload: `src/preload/api/fork-bots/fork-bots-bridge.ts` (`forkBotsApi`) and `fork-bots-api.ts` (the `ForkBotsApi` type). It is exposed as `window.api.forkBots` in `src/preload/index.ts` and `src/preload/api-types.ts`.
- Renderer: `src/renderer/src/components/fork-bots/use-bot-chat-projects.ts` (`useBotChatProjectFilings`, `setBotChatProject`, `useLocalProjects`; it toasts refusals). `BotChatProjectMenuItems.tsx` (`BotChatProjectMenuItems`, `botChatCanBeFiled`) is mounted from upstream `src/renderer/src/components/bots/BotChatRowMenu.tsx`.

**Tests**: None specific. Area 03's `fork-project-settings-owner-only.test.ts` covers the computer rule only indirectly.

**Commits**: `3cf6670122c` (feature), `a3b8966415d` (later fix: menu and drag check the project's computer via `fileBotChatByHand`; this depends on area 03's `fork-computers.ts`).

Per-commit notes:

- `3cf6670122c`: adds `bot-chat-projects.ts`, the `forkBots` IPC channels and handlers, the preload bridge, and the "Move to project" / "Remove from project" menu items mounted in `BotChatRowMenu.tsx`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Replay `a3b8966415d` only after B20/B21 (area 03). `setBotChatProject` itself does not run the computer check: internal callers (handovers, `bot file`) have already checked.

---

## 3. Filed chats listed under their project in the sidebar [B03]

**What**: When the sidebar is grouped by project (`groupBy === 'repo'`), an expanded local project shows a fork row right under its header. The row lists the project's room (added later by B31, area 03) and the bot chats filed under the project, newest first, each with its bot's name and age.

**Why**: The row is fork-owned and is inserted after planning, "so the shared planner and the phone feed never emit it" (commit message). `d561eaee9b1` fixed the case where the rows appeared only in one of two list models.

**How**:

- Row type: `src/shared/fork-bots/fork-project-chats-row-type.ts` defines `ForkProjectChatsRow = { type: 'fork-project-chats', key, projectId, roomGroupId, filings }`. It is added to the row union in `src/shared/sidebar-list/row-types.ts`. `src/shared/sidebar-list/hosts/host-section-rows.ts` gains a `case 'fork-project-chats'` that is never reached; it exists so the switch stays exhaustive.
- Insertion: `src/renderer/src/components/fork-bots/fork-project-chats-row.ts` holds `withForkProjectChatRows(rows, {groupBy, collapsedGroups, setups, filingsByProject, roomsByProject})` and the hook `useForkProjectChatRows`. A row is inserted after each non-repeated, expanded `header` row whose repo is on the local execution host.
- Hook points (upstream files):
  - `listing/use-main-list-model.ts` and `listing/use-section-rows.ts` (the window-state model, fixed in `d561eaee9b1`): wrap the section rows with `useForkProjectChatRows`.
  - `listing/render-row.ts`, `rows/virtual-row-dispatch.tsx`: dispatch to `renderForkProjectChatsVirtualRow` (`ForkProjectChatsVirtualRow.tsx`).
  - `viewport/virtual-rows.ts`: the row height for `fork-project-chats`.
  - `drag/groups.ts` and `drag/worktree-drag-units.ts`: treat the row as a non-draggable non-workspace row.
- i18n: keys in `fork-en.json`.

**Tests**: The sidebar parity and golden fixtures were updated to know about the new row type: `sidebar-list-golden-serialize.test-fixture.ts` and `sidebar-list-parity.test-fixture.ts` under `src/renderer/src/components/sidebar/worktree-list/parity/`.

**Commits**: `6a5e1d10b18`, `d561eaee9b1` (fix: also add the rows to the default window-state list model).

Per-commit notes:

- `6a5e1d10b18`: adds the `fork-project-chats` row type, `withForkProjectChatRows`, `ForkProjectChatsVirtualRow.tsx`, and hooks them into `use-main-list-model.ts`, render dispatch, row heights and drag grouping.

**Removals / upstream behaviour altered**: None.

**Gotchas**: The sidebar builds rows from two list models behind a flag. Hook both, or the rows are invisible in the default model. Every exhaustive switch over `row.type` in the sidebar must learn the new type. These files are upstream hot spots.

---

## 4. Drag a chat onto a project header [B04]

**What**: A bot chat row that can be filed is draggable. Dropping it on a local project header in the sidebar files it there. The header is highlighted while a chat is dragged over it.

**Why**: Reason not recorded beyond the feature itself.

**How**: `src/renderer/src/components/fork-bots/bot-chat-project-drop.ts`:

- Drag MIME type `application/x-orca-fork-bot-chat`, carrying the payload `{chatId, botId}`.
- `botChatDragProps(bot, chat, canBeFiled)` is spread on the row in `BotChatRowMenu.tsx`.
- `useBotChatProjectDrop()` installs document-level drag listeners. It finds headers through the existing `[data-repo-header-id]` attribute, resolves the project with `getProjectHostSetupForRepo`, adds the highlight class `bg-sidebar-accent`, and calls `setBotChatProject`. It is mounted from `fork-project-chats-row.ts`.

**Tests**: None.

**Commits**: `4c7af1b71a3`; the computer check came later in `a3b8966415d` (section 2).

Per-commit notes:

- `4c7af1b71a3`: adds `bot-chat-project-drop.ts`, spreads its drag props on the chat row in `BotChatRowMenu.tsx`, and mounts the drop listener from `fork-project-chats-row.ts`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: It relies on upstream's `data-repo-header-id` attribute on project headers.

---

## 5. Remove the upstream hand-off entry points [B05, B06]

**What**: The workspace context menu no longer offers "Hand to bot…". Chats (header button, menu, usage-limit notice), session history, and terminals (header and menu) no longer offer "Hand off".

**Why**: "Handing work to a bot now happens inside a chat, through orchestration. The flow's files stay so upstream syncs and its catalog keys are untouched; nothing opens it." (B05). "One fork switch turns off the three sources of the action ... Handing off now happens inside a chat." (B06)

**How**:

- B05: `src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeContextMenuPopup.tsx` drops the import and render of `WorktreeHandToBotMenuItem` (from `@/components/bots/hand-to-bot/`). The component files are kept.
- B06: `src/renderer/src/components/fork-bots/fork-hand-off-policy.ts` exports `HAND_OFF_TO_AGENT_OFFERED = false`. It is ANDed into:
  - `native-chat/pane/actions/use-native-chat-hand-off.tsx` (chat availability);
  - `right-sidebar/ai-vault/session-list/AiVaultVirtualRow.tsx` (session-history continue callback);
  - `terminal-pane/session-continuation/terminal-agent-session-continuation.ts` (terminal continuation check).

**Tests**: None.

**Commits**: `f2deb52a909` (B05), `7e91b63a8d1` (B06).

Per-commit notes:

- `f2deb52a909`: deletes four lines from `WorktreeContextMenuPopup.tsx`, the import and render of `WorktreeHandToBotMenuItem`, leaving the hand-to-bot files in place.
- `7e91b63a8d1`: adds `fork-hand-off-policy.ts` with `HAND_OFF_TO_AGENT_OFFERED = false` and ANDs it into the chat, session-history and terminal hand-off checks.

**Removals / upstream behaviour altered**: Upstream "Hand to bot…" and "Hand off to agent" are no longer reachable. Their code and catalog keys remain in place.

**Gotchas**: Keep these as one-line guards, so that upstream edits to the hand-off flow still merge cleanly.

---

## 6. One-line bot rows with a guide line [B07]

**What**: A bot row shows a 20 px picture and the bot's name on one line. Its chats, each with its age, hang off a vertical guide line that starts at the middle of the picture. The second line appears only to name the bot's computer or to say it is down.

**Why**: Reason not recorded.

**How**: Layout changes in `src/renderer/src/components/bots/BotRow.tsx` and `BotSidebarEntry.tsx` (upstream files).

**Tests**: None.

**Commits**: `36ebe781baa`.

Per-commit notes:

- `36ebe781baa`: changes the layout in `BotRow.tsx` and `BotSidebarEntry.tsx` to one line per bot, with the chat list's guide line drawn from the picture's middle.

**Removals / upstream behaviour altered**: Upstream's two-line bot row is gone, except for the host line.

**Gotchas**: Upstream restyles these rows often. Re-apply this by intent, not by diff.

---

## 7. Every chat listed, newest first, capped with "Show older" [B08]

**What**: Upstream listed only chats with an open tab, in state order. The sidebar now lists every chat of the bot, newest first (Home first until B17 removed the pin). Past the 8 most recent chats, chats that are not held fold under the existing "Show older".

**Why**: Reason not recorded beyond the commit text above.

**How**:

- `src/shared/bots/bot-sidebar-chat-groups.ts`: `botSidebarListedChats(chats)` returns all chats.
- `src/shared/bots/bot-sidebar-older-chats.ts`: `BOT_SIDEBAR_RECENT_CHATS_LIMIT = 8` and `splitOlderBotSidebarChats`.
- Renderer: `src/renderer/src/components/bots/BotSidebarChats.tsx` and `use-bot-sidebar-older-chats.ts`.

**Tests**: `src/shared/bots/bot-sidebar-older-chats-claims.test.ts` lost three tests that asserted a tabless chat is hidden. `mobile/src/bots/host-bot-chat-items.test.ts` was aligned in `916f3ebca83`: the upstream merge `6ff8c322748` (not in this area) moved the shared tree test to the fork rule, but its mobile twin still expected tabless chats to be hidden.

**Commits**: `246baf5fdf9`, `916f3ebca83` (test follow-up after the upstream merge).

Per-commit notes:

- `246baf5fdf9`: makes `botSidebarListedChats` return every chat, adds the eight-chat cap to `bot-sidebar-older-chats.ts`, and deletes three tests that expected tabless chats hidden.

**Removals / upstream behaviour altered**: Upstream's "only chats with an open tab" filter was removed.

**Gotchas**: Upstream syncs that touch the bot sidebar tree tests have to be re-aligned to "every chat lists" (this has already happened once).

---

## 8. Bots folded by default [B09]

**What**: Each bot is folded once: existing bots the first time they are seen after the change, and new bots when they appear. Opening a bot unfolds it, and a bot the user unfolds stays unfolded.

**Why**: Reason not recorded.

**How**: `src/renderer/src/components/fork-bots/use-bot-fold-defaults.ts` provides `useBotFoldDefaults(entryKey, groupKey, isActive)`. It stores the folded-once bot keys in localStorage under `orca-fork:bots-folded-once` and folds through upstream's `collapsedGroups` / `toggleCollapsedGroup`. It is called from `BotSidebarEntry.tsx`.

**Tests**: None.

**Commits**: `e72e3d0c35c`.

Per-commit notes:

- `e72e3d0c35c`: adds `use-bot-fold-defaults.ts` (52 lines) and a two-line call to `useBotFoldDefaults` in `BotSidebarEntry.tsx`.

**Removals / upstream behaviour altered**: The default fold state of bots changes.

**Gotchas**: The localStorage key is per window profile. Blocked storage means each bot folds once per launch.

---

## 9. Unread clarity: bold, counts, done dot [B10, B11, B12, B13]

**What**:

- A chat title is bold only while it is unread. Previously the open chat was bold too (B10).
- Each bot row shows a blue count of unread chats, hidden at zero, so a folded bot still shows its count (B11).
- Each project header shows the same count for chats filed under it (B12).
- A "done" status that has been read shows as quiet: on the desktop workspace card it is `inactive`, and on the phone's agent list it is drawn with the idle glyph (B13).

**Why**: B10: "The open chat was bold too, so bold no longer told unread apart." B13: "The dot's colour came from status alone, so a read finish stayed green." The fix `8429feba8d0` addressed this: "A new chat opened and closed without a message left the bubble at 1 with no bold row to clear it."

**How**:

- Host RPC `bots.fork.chatPanes` (params `BotChatsOwn`, permission `workspace`) is in `src/main/runtime/rpc/methods/fork-bots-methods.ts` and is listed in `FORK_BOT_METHODS`, which `src/main/runtime/rpc/methods/bots.ts` spreads. Its implementation is `readBotChatPanes(host, botIds?)` in `src/main/fork-bots/bot-chat-panes.ts`. It returns `Record<botId, BotChatPane[]>` (`{chatId, paneKey}`) built from `buildBotChatBase` / `host.index.base` and skips `chat.empty` (`8429feba8d0`). Bot ids are filtered by `forkReadableBotIds` (another area). It is added to `rpc-params-catalog.generated.ts` and is on the gated list (area 03).
- Renderer: `src/renderer/src/components/fork-bots/use-bot-unread-chat-count.ts` contains `useBotUnreadChatCount`, `useProjectUnreadChatCount` and `useBotLatestChatCondition`. The latter was added later by another area. The hook reads once per host and again for the bots a chat change names, through `src/renderer/src/lib/bot-host-per-bot-read.ts`, which can also hand back a whole host (B12). A chat is unread when its turn ended after this window last acknowledged its pane.
- UI: `UnreadCountBubble.tsx` is rendered in `BotRow.tsx` / `BotSidebarRow.tsx`. `ProjectUnreadBubble.tsx` is rendered in `sidebar/worktree-list/rows/SectionHeader.tsx`.
- B10: a one-line change to the bold condition in `BotSidebarChats.tsx`.
- B13: `WorktreeCardStatusSlot.tsx` uses `status = ownStatus === 'done' && !isUnread ? 'inactive' : ownStatus`. `mobile/src/agents/MobileAgentListRows.tsx` gained `readDoneIsQuiet(row)` (read `done` drawn as `idle`). `81050bf0eaf` (area 09) later removed `readDoneIsQuiet` and the `GLYPH_STATUS` map; on `main` the row's shown state comes from `agentListStatusShown(row.dotState, row.childWork ?? null)` in `src/shared/fork-bots/chat-child-work`.

**Tests**: The lazy RPC registry partition test (`src/main/runtime/rpc/methods/lazy-rpc-method-registry.test.ts`) caught the original method name (see Gotchas).

**Commits**: `9b46979c65f` (B10), `1fe65249734` (B11), `cc138f1edb3` (B11 fix: rename `fork.bots.chatPanes` to `bots.fork.chatPanes`), `8429feba8d0` (B11 fix: empty chats are not counted), `6fa97a28186` (B12), `5cd9c169723` (B13).

Per-commit notes:

- `9b46979c65f`: a one-line change in `BotSidebarChats.tsx` so the chat title is bold only when unread, not when open.
- `1fe65249734`: adds `bot-chat-panes.ts`, the `fork.bots.chatPanes` RPC method, `useBotUnreadChatCount` and `UnreadCountBubble.tsx`, rendered in `BotRow.tsx` and `BotSidebarRow.tsx`.
- `cc138f1edb3`: renames the RPC method from `fork.bots.chatPanes` to `bots.fork.chatPanes` in four files so the lazy `bots.` group loads it.
- `6fa97a28186`: makes the chat-pane call return each chat with its pane, adds `useProjectUnreadChatCount` and `ProjectUnreadBubble.tsx`, rendered in `SectionHeader.tsx`.
- `5cd9c169723`: shows a read `done` as `inactive` in `WorktreeCardStatusSlot.tsx` and adds `readDoneIsQuiet` to the phone's `MobileAgentListRows.tsx`.

**Removals / upstream behaviour altered**: Upstream bolded the open chat and kept "done" green after it was read.

**Gotchas**: The runtime loads RPC method groups lazily by name prefix. A fork method must sit under its group's prefix (`bots.`), or it only answers after another call has loaded the group.

---

## 10. The Home chat is an ordinary chat [B17]

**What**: The bot's Home chat is titled from its content (tab title, conversation name, else the agent's default label), sorted by recency instead of pinned first, and drawn with the chat glyph instead of the house. Orca no longer names a new Home "Home", and opening a bot releases that name from its current Home. A bot with no Home yet shows no Home row. The quiet inbox itself (mail, notes) still routes to Home.

**Why**: "The bot's Home Chat is an ordinary chat to the owner." (commit message)

**How**:

- `src/main/bots/bot-home-chat-name.ts`: upstream's `releaseReplacedHomes` is replaced by `releaseHomeNames(host, bot)`, which renames every conversation in the bot's home that bears the Home name, the current Chat included. Upstream's `setUserConversationName(..., BOT_CHAT_NAME, 'rename')` call is removed.
- `src/main/runtime/rpc/methods/bots-kickoff.ts`: calls `releaseHomeNames` under the Chat's lock.
- `src/main/bots/bot-chat-tree-base.ts`, `bot-chat-tree-overlay.ts`, `src/shared/bots/bot-chat-tree.ts` and `bot-chat-tree-model.ts`: title and order changes for Home.
- `src/shared/bots/bot-sidebar-chat-groups.ts`: `botSidebarListedChats` filters out `NO_HOME_CHAT_ID` (`''`), and Home is no longer pinned.
- `BotChatOriginIcon.tsx`: uses the chat glyph. `BotSidebarChats.tsx` has a simplified Home branch.

**Tests**: None added.

**Commits**: `0d20cafda12`.

Per-commit notes:

- `0d20cafda12`: replaces `releaseReplacedHomes` with `releaseHomeNames`, drops the Home pin and fixed title in the chat-tree and sidebar-group files, and swaps the house glyph for the chat glyph.

**Removals / upstream behaviour altered**: The upstream "Home" name, the Home pin and the house glyph are removed. `releaseReplacedHomes` is renamed and broadened.

**Gotchas**: Mail routing to Home is unchanged; only presentation changes. B19 removes the remaining "New Home Chat" entry.

---

## 11. Clicking a bot opens a new chat [B18]

**What**: Clicking a bot's sidebar row (or pressing Enter on it) opens the bot's page and starts a new ordinary chat, the same way the Chats panel's New chat does. An empty chat whose tab is open is reused, and an empty chat drops from the list once its tab closes. An offline bot's row only opens its page.

**Why**: The owner's rule: "every bot row opens a blank chat" (source comment in `start-bot-row-chat.ts`).

**How**: `src/renderer/src/components/fork-bots/start-bot-row-chat.ts` provides `startBotRowChat(bot)`, which uses `startAndOpenBotChat` and `startBotSession(bot, {agent})`. It is called from `BotRow.tsx`'s activate handler after the page opens.

**Tests**: None.

**Commits**: `93555921165`.

**Removals / upstream behaviour altered**: Upstream opened the bot's page (its Home) without starting a chat.

**Gotchas**: Start the chat only after the page switch, so the switch is not treated as the user navigating away.

### 11a. Every bot entry starts a new chat, the assistant's too (desktop half of `def910903f2`)

**What**: After `93555921165` the sidebar row started a new chat, but `44997869256` (A10, area 05) made the assistant's (Willy's) row open its ongoing Home chat instead, and the other desktop bot entry points still opened the bot's Home tab. `def910903f2` makes every desktop bot entry start a new blank chat: the sidebar row for every bot including the assistant, a face in the collapsed Bots preview, a bot row in the command palette (Cmd+K), and a member in a bot group's header menu. The phone half of the commit (Needs me opens a new chat; long-press bot options sheet with New chat, Open Home Chat, Items, Settings, Mute, Pause) is documented in area 09.

**Why**: From the commit message: the sidebar assistant row, collapsed preview, command palette, group member list and phone Needs me row "start a new chat instead of the Home Chat". The source comment in `start-bot-row-chat.ts` gives it as "the owner's rule: every bot row opens a blank chat". The Home chat stays reachable through the bot's page and the phone's options sheet.

**How**:

- `src/renderer/src/components/fork-bots/start-bot-row-chat.ts` `startBotRowChat(bot)`: removes the `ongoing` branch (`currentForkBotsSettings()?.assistantBotId === bot.id` choosing `openBotChat(bot)`) and the `openBotChat` / `currentForkBotsSettings` imports. It always calls `startAndOpenBotChat(bot, () => startBotSession(bot, { agent: bot.agent }), onError)`.
- `src/renderer/src/components/bots/bot-session-open.ts` `startAndOpenBotChat(bot, start, onError, onOpened?)`: new optional fourth callback, called with the session id only when `openBotChatTab` reports the tab opened (not when a newer move abandoned the open).
- `src/renderer/src/components/bots/BotCollapsedPreview.tsx` `openChat`: replaces `openBotHomeTab(bot)` with `openBotFromSidebar(bot, onOpenBot)` (exported from `BotRow.tsx`) followed by `startBotRowChat(bot)` unless `readBotHostState(bot.hostId) === 'offline'`, matching the row. Drops the `toast`, `openBotHomeTab` and `botErrorMessage` imports.
- `src/renderer/src/components/bots/BotGroupPanelHeader.tsx` `MemberRow`: the `DropdownMenuItem` `onSelect` calls `startBotRowChat(bot)` instead of `openBotHomeTab(bot)`.
- `src/renderer/src/components/bots/bot-palette-source.tsx` `botRow(...).onSelect`: calls `startAndOpenBotChat(bot, () => startBotSession(bot, { agent: bot.agent }), toastError, onOpened)`; `onOpened` checks the palette generation, then calls `requestOpenedChatFocus(structuredAgentSessionTabId(sessionId))` and `revealBotSidebarRowAfterOpen(...)` with the new chat's tab. The fallback to the workspace's active tab is gone, so `activeTabOf` is deleted from `bot-palette-open-focus.ts`.
- Unchanged: the ordering from A10 (`withAssistantFirst`, `withOngoingChatFirst` in `fork-assistant/assistant-sidebar-order.ts`) still puts the assistant first and its open Home chat first under it.

**Tests**: No test was added for the new-chat action on desktop or phone. The nearest test for this flow is `mobile/src/home/menu/recent-chats.test.ts` ("lists main chats only, never a worker, live, orphaned or matched by a search"), which checks that the phone's Recents list shows main chats only, so the new chats these entries start appear there and their workers do not. That file was added by `a038db99b92` (the commit just before, which first made phone bot rows start a new chat), not by `def910903f2`; it does not test the start-chat action itself.

**Commits**: `def910903f2` (desktop files above; mobile files in area 09). It reverses the "opens its ongoing chat" half of `44997869256` (area 05, §10).

**Removals / upstream behaviour altered**: Upstream's collapsed preview, command palette and group member menu opened the bot's Home tab (`openBotHomeTab`); they now start a new chat. The fork's own A10 click behaviour for the assistant is removed. `activeTabOf` is deleted.

**Gotchas**: Replay after A10 (`44997869256`) or skip A10's `start-bot-row-chat.ts` branch entirely. `bot-palette-source.tsx`, `BotCollapsedPreview.tsx` and `BotGroupPanelHeader.tsx` are upstream files. Keep the offline check in the collapsed preview: an offline host's bot opens its page but cannot start a chat.

---

## 12. Requests from other bots open a new chat; "New Home Chat" removed [B19]

**What**: A `handoff` or `question` sent with `--to bot:<name>` and no `--chat`, from another bot, now opens a new chat on the receiving bot (as `--chat new` does) instead of landing in its Home Chat. The owner's mail, status notes, item mail, a bot's mail to itself, group sessions and mail from a paired computer still go to Home. The tab bar's + menu and its search in a bot's home no longer offer "New Home Chat".

**Why**: The source comment cites "plan decision 25". The commit says the CLI help was updated to say where a request without `--chat` now lands.

**How**:

- `src/main/fork-bots/bot-request-new-chat.ts` provides `opensBotRequestChat(runtime, {to, sender, callerSessionId, params})`. It returns true only for `type` handoff/question with no `item`, where the sending chat (the creator chat for a worker, via `creatorSession`) belongs to a different bot and is not a group member session.
- Hook: `src/main/runtime/rpc/methods/orchestration/messaging/bot-chat-address.ts` treats `chat === undefined && opensBotRequestChat(...)` as a new-chat request.
- CLI help text: `src/cli/specs/bot.ts` and `src/cli/specs/orchestration.ts`.
- `src/renderer/src/components/bots/BotNewChatMenuItems.tsx` drops the `newHomeChat` item. `bot-new-chat-search-options.ts` drops its option.

**Tests**: `bot-new-chat-search-options.test.ts` was deleted because it only covered the removed menu's options. `src/main/runtime/rpc/methods/orchestration/messaging/bot-status-note.test.ts` now addresses Docs' chat explicitly (`bb68a5ffe95`); what it checks is unchanged.

**Commits**: `1d5c94cbb90`, `bb68a5ffe95` (test follow-up).

Per-commit notes:

- `1d5c94cbb90`: adds `bot-request-new-chat.ts` and its hook in `bot-chat-address.ts`, updates the CLI help, removes "New Home Chat" and deletes its search-options test.

**Removals / upstream behaviour altered**: The upstream default (no `--chat` goes to Home) changed for bot-to-bot handoffs and questions. The upstream "New Home Chat" menu item was removed.

**Gotchas**: B29 (area 03) later files the new chat under the sender's project. Replay B19 first.

---

## Coverage

22 of 22 commits for this section referenced, checked by script against the Appendix A rows for this section. Also documents the desktop half of `def910903f2` (filed in areas file 15; §11a).

## Unverified

- The "plan" and "decision" numbers (for example, decision 25) cited in comments refer to a planning document that is not in the repo; I could not read it.
- Visual details of B07 (20 px picture, guide-line geometry) are taken from the commit message and were not re-measured in the code.
- The exact bold condition changed by B10 in `BotSidebarChats.tsx` was not re-read line by line.
