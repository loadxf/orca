# 08. Desktop and shared chat/bot UX (Dec 3-6)

Area summary. This area covers the chat and bot user experience built Dec 3-6 on the desktop renderer, the
host (main process) pieces those features need, and the shared helpers the phone also reads. It starts with
one large direct-to-main commit (`bff026dadf7`, not in any PR) that introduced seven features at once: the
four-state chat condition, the assistant renamed to Willy, in-chat model switching, bot handoff,
Finish (later Finalize Chat) with chat archive, theme default parity, and the project label under the
composer. PR #15 (`loadxf/chat-list-ux-fixes`) fixed and extended those; PR #17
(`loadxf/claude-style-menu`) moved Finish into menus, froze the assistant at the top of the bots list,
gave it a picture and hid background runs; PR #18 (`loadxf/mobile-fixes-dec05`) rewrote Finalize as a
hidden Orca message; PR #19 (`loadxf/mobile-audit-dec06`) added phone-side assistant settings, main-chat
status from child work, Get status, a denser project tree and suggested replies; PR #20
(`loadxf/mobile-round-dec06b`) added row menus and long-press options everywhere, animated working
indicators, provider switch that keeps the chat, Copy/Edit/Retry on messages and UI density. Mobile
screens for the same features (`mobile/src/**`) are described in area 09 (`09-*.md`); this file names the
mobile files only where the shared contract matters. No ai-vault commits are in this area.

Replay order follows the sections below. Every feature depends on the fork foundation (area 01: fork store,
`assertForkOwner`, `ForkCaller`, `fork-en.json` catalog) and on Bots/Assistant (areas 02-05: `BotRow`,
`bot-chat-tree`, `assistantBotId`, `ask-first-commands`).

## 1. Four-state chat condition (Done / Resolve / Working / Needs You)

**What**: Every chat listing (bot chat tree rows, project chat rows, workspace card agent rows, worker
rows, the active chat's composer footer) shows one of four conditions: Done (green), Resolve (red),
Working (blue, spinning), Needs You (orange). Resolve is a button that sends the chat a fix request. A bot
row that is not running keeps its latest chat's condition; a quiet bot with nothing open says Done.

**Why**: Commit `bff026dadf7` body: "Add 4-state Done/Resolve/Working/Needs You status indicators".
`32a8e77a205`: "The phone counted every chat as failed: an empty failure list split into ['']. Resolve now
means an actionable usage limit, an unresolved setup failure, or a latest turn that failed, was stopped or
lost its agent." `e113d6a58b7`: "Willy showed no status when none of its chats was open to read."
`0fc50c6241a`: "The Resolve button keeps its word: it is an action, not a status" (PR #17 made status
icon-only with the word as tooltip).

**How**:
- `src/shared/fork-bots/chat-condition-status.ts`: `ChatConditionStatus`, `classifyBotChatCondition`
  (reads `BotChatTreeChat` fields `live`, `running`, `runningTotal`, `finished`, `failedTotal`, `closed`,
  `turnDone`, `lastActiveAt`; precedence needs-you > resolve (issue / failed running worker) > working >
  resolve (failed totals) > done), `classifyWorkerCondition`, `classifyAgentDotCondition`,
  `classifyActiveChatCondition`, `latestRootTurnStoppedOrFailed` (added by `32a8e77a205`, reads root
  journal items via `readAgentJournalTurnOutcome` / `agentTurnVerdict`), and `chatConditionWithChildWork`
  (section 12).
- `src/shared/fork-bots/fork-chat-actions.ts`: `FORK_RESOLVE_PROMPT`, the text Resolve sends.
- Renderer: `src/renderer/src/components/fork-bots/ChatConditionBadge.tsx` (`ChatConditionBadge`), mounted
  in `BotChatTreeGroup.tsx`, `BotSidebarChats.tsx`, `WorkerActivityRow.tsx`, `ForkProjectChatsVirtualRow.tsx`,
  `worktree-card-compact-agent-row.tsx`, `worktree-card-title-status.tsx`, and in the composer via
  `NativeChatComposerActions.tsx` / `NativeChatStructuredSession.tsx`.
- Theme tokens in `src/renderer/src/assets/main.css`: `--chat-condition-{done,resolve,working,needs-you}`
  with light values `#15803d/#dc2626/#2563eb/#c2410c` and dark `#4ade80/#f87171/#60a5fa/#fb923c`, exposed to
  Tailwind as `--color-chat-condition-*`. Mobile mirrors them as `chatCondition*` in
  `mobile/src/theme/mobile-theme.ts`.
- Bot row: `BotRow.tsx` reads `useBotLatestChatCondition` (`use-bot-unread-chat-count.ts`, section 6);
  `e113d6a58b7` makes a bot with nothing running or waiting fall back to `done` (desktop `BotRow.tsx`, phone
  `mobile/src/bots/mobile-bot-row-condition.ts`).

**Tests**: `src/shared/fork-bots/chat-condition-status.test.ts`; `mobile/src/bots/mobile-bot-row-condition.test.ts`.

**Commits**: `bff026dadf7` (introduces), `32a8e77a205` (Resolve only when stopped/failed; tapping sends
`FORK_RESOLVE_PROMPT`), `e113d6a58b7` (Done on a quiet bot), `0fc50c6241a` (Resolve keeps its word).
Animation and placement: section 17. Child work: section 12.

**Removals / upstream behaviour altered**: Upstream worktree card status slot (`WorktreeCardSlot.tsx`,
`WorktreeCardStatusSlot.tsx`) shows the fork badge instead of the stock status for chats with a condition.

**Gotchas**: `worktree-card-compact-agent-row.tsx` is touched by six commits in this area and by upstream
often; rebase it carefully. Keep the precedence order in `classifyBotChatCondition`; tests pin it.

### 1a. Chat status shown as its icon alone (desktop half of `8322182ab96`)

**What**: Done, Working, Resolve and Needs You show as their icons only (green check, spinning dashed
ring, red alert circle, orange triangle); the word is the tooltip and what a screen reader announces.
Worker rows in the bot chat tree that printed "Needs you" beside the same icon drop the visible word too
and show the elapsed time instead. The Resolve button later got its word back (see below). The phone
half of the commit (`mobile/src/fork-bots/MobileChatConditionBadge.tsx`,
`mobile/src/bots/MobileBotWorkerRow.tsx`, `mobile/src/agents/MobileAgentListRows.tsx`) is documented in
area 09.

**Why**: From the commit message: the statuses "show as their icons ... on desktop and mobile, with the
word kept as the tooltip and what a screen reader says. Rows that printed 'Needs you' or 'Failed' beside
the same icon drop the word too." Why icons alone were preferred: Reason not recorded.

**How**:
- `src/renderer/src/components/fork-bots/ChatConditionBadge.tsx` `ChatConditionBadge`: drops the
  visible `<span>{label}</span>` and the `textClass`/`gap-1 whitespace-nowrap` text styling; icons grow
  one step (`sm`: `size-4`, `xs`: `size-3.5`). The status `<span>` gets `role="img"`,
  `aria-label={label}` and `title={label}`. The Resolve `<button>` gets
  `aria-label` = `fork.chatCondition.resolveAction` ("Resolve: ask the chat to fix it") beside its
  existing `title`, and its hover changes from `hover:underline` to `hover:opacity-80`. Labels still
  come from `fork.chatCondition.{done,resolve,working,needsYou}`; no catalog keys added.
- `src/renderer/src/components/bots/BotChatTreeWorkerRow.tsx` `Meta`: for `worker.state ===
  'needs-you'` it renders `<span className="sr-only">` with `bots.chats.needsYou` plus `<Elapsed>`,
  instead of the visible orange text.
- Final shape on `main`: `0fc50c6241a` (same day, later) restores a visible word inside the Resolve
  button only ("its word says what a click does"), and the status span's classes now read
  `inline-flex shrink-0 items-center gap-1 leading-none` (gap restored for the button's icon and word).
  Non-button statuses remain icon-only.

**Tests**: None added; `chat-condition-status.test.ts` covers the classification, not the rendering.

**Commits**: `8322182ab96`; partly reversed for the Resolve button by `0fc50c6241a`.

**Removals / upstream behaviour altered**: None upstream; changes the fork's own badge from §1.

**Gotchas**: Apply after §1 and before `0fc50c6241a` and `25e5bb76341` (§17), which edit the same
component. Any new caller that relied on the badge's visible text for layout width now gets an icon only.

## 2. Willy as the default assistant name and the "Assistant" label

**What**: The personal assistant is created as "Willy". In every bot list (sidebar, pickers, group
members, search results, Hand to bot, item filters, Handoff dialog) it leads with an "Assistant" tag and is
separated from the other bots by a rule.

**Why**: `bff026dadf7`: "rename default personal assistant to Willy". `6f5f94822ae` and `8ed5376be29`:
"Willy leads with its 'Assistant' label and sits apart from the other bots, as in every other bot list".

**How**:
- `src/main/fork-assistant/assistant-create.ts`: `ASSISTANT_NAME = 'Willy'` (was `'Assistant'`).
  `assistant-read-guard.ts` and `ask-first-commands.ts` adjusted for the name.
- `src/renderer/src/components/fork-assistant/AssistantNameTag.tsx` (`AssistantNameTag`), used by
  `BotGroupMemberRow`, `BotGroupReplyPicker`, `BotGroupRow`, `BotRow`, `BotSearchResultRow`,
  `HandToBotFlow`, `BotItemsFilter`, `ForkHandoffBotDialog`; `BotPickList.tsx`, `BotSidebarEntry.tsx`,
  `SidebarBotsSection.tsx` sort the assistant first and draw the rule. Identification uses
  `assistantBotId` from fork bots settings (area 05).

**Tests**: `src/main/fork-assistant/assistant-settings-guard.test.ts` (name updated).

**Commits**: `bff026dadf7`, `6f5f94822ae`, `8ed5376be29`.

**Removals / upstream behaviour altered**: None (assistant is fork-only).

**Gotchas**: Existing profiles keep whatever name their assistant already had; only creation changes.

## 3. Personal assistant block in Willy's settings

**What**: Opening Willy's settings starts with a "Personal assistant" block explaining what sets it apart,
with its own settings (Always allow, What powers it, Quiet hours and limits, Routines) grouped under it.

**Why**: `56e0c0a48a6` body (quoted above). PR #15: "Willy labelled Assistant with its own settings block".

**How**: `src/renderer/src/components/fork-assistant/AssistantSettingsSection.tsx`
(`AssistantSettingsSection`), rendered by `src/renderer/src/components/bots/settings-view/BotSettingsRoot.tsx`
when the bot is the assistant (replaces the scattered assistant sections there). Strings in `fork-en.json`.

**Tests**: None specific.

**Commits**: `56e0c0a48a6`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Phone counterpart is section 11.

## 4. Assistant default picture

**What**: The assistant gets a default picture once, unless the owner already chose one; any later owner
pick wins.

**Why**: `bd69405c8c3`: "Willy now wears the blue Orca logo... An assistant made before this gets it once
at the next start, unless the owner had already uploaded a picture". `a39c6c99c96`: "A picture the owner
sets while it is being written wins, and the mascot it replaces is kept so the owner can go back to it."

**How**: `src/main/fork-assistant/assistant-default-picture.ts` (`giveAssistantDefaultPicture`,
`AssistantPictureHost`), called from `assistant-create.ts` (on create) and `assistant-startup.ts` (once at
start). A fork-store receipt (kind `assistant`, key `default-picture`) records `{ botId, avatar, givenAt }`.
The write is revision-checked against `bot.avatarRevision` and keeps `generatedOverMascot`.

**Final shape differs**: these two commits shipped `resources/bot-avatars/assistant-orca.png` (blue mark).
Later commits outside this area (`0f42e26b049`, `c8370feaa2f`, `7cb164c5c17`) replaced it: on `main` the
default is `ASSISTANT_DEFAULT_AVATAR = mascotAvatar('F16')`, the PNG `assistant-orca.png` is gone
(`resources/bot-avatars/willy-fas-03.png` remains), and the earlier blue mark (`uploadAvatar('acb9f6c7f5a03548')`)
and FAS-03 defaults migrate to F16 only while untouched. Replay these two commits for the
revision-checked "give once" mechanism; take the picture choice from that later work.

**Tests**: `src/main/fork-assistant/assistant-default-picture.test.ts`, `assistant-settings-guard.test.ts`.

**Commits**: `bd69405c8c3`, `a39c6c99c96` (revision tie). Superseded in picture choice by the commits named above.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Must never overwrite an owner upload; the revision check is the guard.

## 5. Frozen assistant at the top of the bots list

**What**: In the desktop sidebar (and the phone's Bots page) the assistant row stays pinned at the top while
other bots scroll under it, as long as it takes at most half the list.

**Why**: `0a0a1bc2fc9` body; `0fc50c6241a` (adversarial review): "stays frozen only while it takes at most
half the list, so an unfolded one with many chats can't hide the other bots; it lets go while a bot is
dragged, so drop slots are measured from real places; revealed rows land below it; its ref no longer churns."

**How**: `src/renderer/src/components/bots/BotSidebarVirtualRows.tsx`: `useFrozenFirst` with a
ResizeObserver and `FROZEN_MAX_SHARE = 0.5`; `flowSpacers`; frozen first entry rendered sticky.
`bot-sidebar-virtual-scroll.ts` adds `frozenFirstHeight(list)` used by `reveal-bot-sidebar-row.ts` so
revealed rows scroll below it. `SidebarBotsSection.tsx` passes the assistant first. Phone:
`mobile/src/home/bots/MobileHomeFrozenAssistant.tsx` (area 09).

**Tests**: `src/renderer/src/components/bots/BotSidebarVirtualRows.fixture.tsx` (12 extra bots case).

**Commits**: `0a0a1bc2fc9`, `0fc50c6241a`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Must release while dragging (drop-slot geometry).

## 6. Sidebar: Bots header, right-side status, unread dots

**What**: The Bots section gets the stronger section header and a heavier rule above Projects. Bot rows
show their status on the right. Unread threads are bold with a green leading dot; a folded agent pill
carries the unread count.

**Why**: `3dfee2d5564` body. `d02a18cf980`: Reason not recorded beyond the subject. PR #15: "green unread
dot instead of the bell".

**How**: `src/renderer/src/components/sidebar/SidebarSectionHeader.tsx` (emphasis variant),
`SidebarBotsSplit.tsx` (rule), `SidebarBotsSection.tsx`. `src/renderer/src/components/fork-bots/UnreadThreadDot.tsx`
(`UnreadThreadDot`), `use-bot-unread-chat-count.ts` (`useBotUnreadChatCount`, `useBotLatestChatCondition`,
`useProjectUnreadChatCount`), used in `BotRow.tsx`, `BotChatTreeGroup.tsx`, `BotSidebarChats.tsx`,
`ForkProjectChatsVirtualRow.tsx`, `worktree-card-compact-agent-row(s).tsx`, `WorktreeCardStatusSlot.tsx`.
PR #15 notes the counts reuse chat panes already read (no new reads).

**Tests**: None specific.

**Commits**: `d02a18cf980`, `3dfee2d5564`.

**Removals / upstream behaviour altered**: Upstream bell-style unread marker on these rows replaced by the dot.

**Gotchas**: `WorktreeCardStatusSlot.tsx` is an upstream file.

## 7. Chat actions: Switch provider (model switch), Handoff to bot, natural-language commands

**What**: The chat's model menu leads with chat actions. Switch provider (originally "Switch model") lists
installed providers as tabs with live models, preselects the chat's current model, and either switches in
place (same provider: only the model option changes) or continues in a new chat on another provider.
Handoff to bot moves the chat to another bot with a note; the new chat opens. Typing "switch to X",
"use model X" or "hand off to Bot: note" in the composer does the same.

**Why**: `bff026dadf7`: "add in-chat model switching and bot handoff (dropdown + natural language)".
`c30a237fcd2`: "'Switch model' is now 'Switch provider'"; lists "only the providers the computer runs".
`123d491d1ac`: same-provider switch "sent an empty fingerprint, so the host refused it". `d79d3e67554`:
"It preselected the provider default (GPT-6.2-Sol) after a switch to Astra". `ead92ecf08d`: tabs, prefetch,
cache "instead of waiting on every model listing".

**How**:
- Shared: `src/shared/fork-bots/fork-chat-actions.ts` (`ForkSwitchChatModelParams`,
  `ForkSwitchChatModelResult`, `ForkHandoffChatParams`, `ForkHandoffChatResult`);
  `src/shared/fork-bots/chat-nl-commands.ts` (`parseChatNlCommand` -> `{kind:'switch'}` /
  `{kind:'handoff', targetBot, note}`, `matchHandoffBotTarget`, `matchSwitchModelTarget`).
- Host: `src/main/fork-bots/fork-switch-model.ts` (`switchChatModel`, `buildFullChatContinuationPrompt`):
  `assertForkOwner`, `readSwitchableChat`, query matching against `host.readModelCatalog({savedOnly:true})`;
  same provider -> `host.setOption` per pick with the payload fingerprint (`123d491d1ac`); other provider ->
  `continueChatWithModel` (section 18). `src/main/fork-bots/fork-handoff-chat.ts` (`handoffChatToBot`):
  resolves target by id or name, builds a handoff prompt ("This session was handed off to you..." plus
  "Owner note"), keeps the project filing via `readBotChatProject`.
- RPC: `src/main/runtime/rpc/methods/fork-bots-continue-methods.ts` (`FORK_BOTS_CONTINUE_METHODS`):
  `bots.fork.switchChatModel`, `bots.fork.handoffChat`; listed for phones in
  `runtime-rpc-mobile-bot-methods.ts`; params in `rpc-params-catalog.generated.ts`.
- Renderer: `ChatSessionActionsMenu.tsx` (`ChatSessionActionsMenu`, `ForkChatActionDialogs`,
  `ForkChatActionDialogKind`), mounted in `NativeChatSessionOptionPickers.tsx` (upstream model picker);
  `ForkSwitchModelDialog.tsx` seeded from the chat's model option (`d79d3e67554`); `ForkHandoffBotDialog.tsx`;
  `fork-chat-nl-dispatch.ts` (`tryHandleForkChatNlCommand`) called from
  `use-native-chat-structured-composer-send.ts` before a normal send; `ForkChatComposerContext.tsx`
  (`ForkChatComposerProvider`, `useForkChatComposerContext`) carries session id, project name and actions
  into composer controls.
- Phone sheets (`MobileChatSessionActionsSheet.tsx`, `MobileForkChatActionBodies.tsx`,
  `mobile-switch-providers.ts`): area 09.

**Tests**: `src/shared/fork-bots/chat-nl-commands.test.ts`.

**Commits**: `bff026dadf7`, `48d43fd9984` (gate fixes: `finally` moved to `runWithFinally` for the React
Compiler, duplicate `sidebar.cardSlot` keys dropped from all locales), `c30a237fcd2` (actions first, rename,
phone), `123d491d1ac` (fingerprint), `8ed5376be29` (Assistant in Handoff pickers), `d79d3e67554`
(preselect current model), `ead92ecf08d` (tabs, prefetch, cache).

**Removals / upstream behaviour altered**: Upstream `NativeChatSessionOptionPickers.tsx` model menu gains a
leading fork action group.

**Gotchas**: Host refuses an option write without the fingerprint the desktop picker sends. React Compiler
rejects `try/finally` inside components; use the module-level `runWithFinally` helper.

## 8. Finish -> Finalize Chat and chat archive

**What**: Finalize Chat asks the chat to review only its own history and update memory. If the reply is
`ALL_COMPLETE`, the chat is archived (closed, hidden from bot chat trees, unarchivable); otherwise a "Still
Open" list is shown. It started as a hover "Finish" pill on chat rows; it now lives in the row right-click
and ⋯ menus, the workspace card menu (when opened from the agent row), the in-chat model menu and phone
long-press. The review is sent as a hidden Orca message: no client draws it, it never becomes the preview
or a rewind target, and it is refused on busy or queued chats.

**Why**: `1e32417f938`: "A chat row no longer carries a Finish pill a stray click could hit."
`0fc50c6241a`: Finalize was "unreachable" from a workspace card agent row; "Finalizing…" shows at once and a
second pick is dropped. `ead92ecf08d`: "no prompt is left in the composer and no rewind error appears".

**How**:
- Shared: `fork-chat-actions.ts`: `ForkFinishChatParams`, `ForkFinishChatResult`,
  `ForkUnarchiveChatParams`, `FINISH_COMPLETE_SENTINEL = 'ALL_COMPLETE'`, `FINISH_REVIEW_PROMPT`,
  `FinishReviewTurnEnd`, `finishReviewReplyOf`, `parseFinishReviewReply`.
- Host: `src/main/fork-bots/fork-finish-chat.ts` (`finishChat`): owner-only, in-flight set per session,
  refuses busy chats (`chatIsIdle`, `isUnsettledQueuedMessage`), sends via `sendAgentTurn` with a
  `beforeRun` admission (made async-capable in `send-agent-turn.ts`), watches its own turn with
  `watchBotTurnEnds` (180 s timeout), archives on a clean `complete`. `src/main/fork-bots/fork-chat-archive.ts`:
  fork-store kind `chat-archive` records `{archivedAt, sessionId}`; `isChatArchived`,
  `listArchivedChatIds`, `archiveChatRecord`, `archiveChatSession` (closes via `closeBotSession`),
  `unarchiveChatSession`. `src/main/bots/bot-chat-tree-base.ts` drops archived rows.
  `fork-bots-settings.ts` exposes `archivedChatIds` and `chatProjects` (types in
  `fork-bots-settings-types.ts`; `listBotChatProjectsFromStore` split out of `bot-chat-projects.ts`).
- RPC: `bots.fork.finishChat`, `bots.fork.unarchiveChat` in `fork-bots-continue-methods.ts`.
- Hidden message plumbing (`ead92ecf08d`): `latestStructuredAgentSessionUserItem(items, asked)` in
  `structured-agent-session-latest-request.ts` skips hidden sends; `journal-sql-status-items.ts`,
  `journal-sql-lifecycle-reads.ts`, `journal-async-question-index.ts` apply the same rule in SQL;
  `agent-session-rewind.ts` / `native-chat-rewind-eligibility.ts` exclude them; `queued-message-edit.ts`.
  `native-chat-quiet-turn-rows.ts` logic moved to shared `nativeChatBotIntroTurn`
  (`src/shared/native-chat/transcript/turns/native-chat-bot-intro-turn.ts`), read by desktop and mobile.
- Renderer: `use-finish-chat-action.ts` (`useFinishChatAction`, renamed from `ChatFinishPill.tsx`),
  `FinalizeChatMenuItem.tsx` (`FinalizeChatMenuItem`), `BotChatRowMenu.tsx`, `ChatSessionActionsMenu.tsx`,
  workspace card: `WorktreeContextMenuPopup.tsx`, `WorktreeContextMenuView.tsx`,
  `worktree-context-menu-policy.ts`, `worktree-card-compact-agent-row.tsx`.

**Tests**: `src/shared/fork-bots/fork-finish-chat.test.ts` (reply parsing, `finishReviewReplyOf`).

**Commits**: `bff026dadf7` (Finish pill, archive), `48d43fd9984` (Still Open bullet regex escape),
`1e32417f938` (pill removed, menus, `ChatFinalizeContextMenu.tsx` added), `39f6c5740f9` (drop pill tooltip
string), `0fc50c6241a` (`ChatFinalizeContextMenu.tsx` deleted, replaced by `FinalizeChatMenuItem.tsx` and a
card-menu entry; pending state), `ead92ecf08d` (hidden Orca message, refusals, withdraws queued items).

**Removals / upstream behaviour altered**: Upstream "latest request" preview, rewind eligibility and
quiet-turn rows now skip Orca hidden sends. `ChatFinishPill.tsx`, `ChatFinalizeContextMenu.tsx` and
`mobile/src/fork-bots/MobileChatFinishPill.tsx` no longer exist.

**Gotchas**: Archive only on the review turn's own clean answer; any other end archives nothing. Keep the
SQL and TS "hidden send" rules in step.

## 9. Theme default parity and project label under the composer

**What**: Onboarding defaults theme to `system` (was `dark`); the web client applies the stored theme
before first render and follows the OS when `system`; the phone reads the OS scheme at start. The composer
footer shows the chat's project (filed project for bot chats, else the repo's project) with a folder icon.

**Why**: `bff026dadf7`: "align system/dark/light theme defaults, and show the active project label below the
composer across desktop, web, and mobile". `48d43fd9984`: "the web entry reads its stored theme directly".

**How**: `use-onboarding-flow.ts` (`settings?.theme ?? 'system'`); `src/renderer/src/web/main.tsx` calls
`applyDocumentTheme(getStoredSettings().theme ?? 'system', ...)` at module load and listens to
`prefers-color-scheme` when no environment is set. Project label: `NativeChatComposerWorkspace.tsx`
(`filedProjectName` prop, `FolderKanban` icon, `data-composer-project`), `native-chat-composer-workspace.ts`
(`projectName` from `state.projects` by `sourceRepoIds`), `NativeChatComposerDetails.tsx`; filed names come
from fork settings `chatProjects`.

**Tests**: None specific.

**Commits**: `bff026dadf7`, `48d43fd9984`.

**Removals / upstream behaviour altered**: Upstream onboarding default theme changed from `dark` to `system`.

**Gotchas**: `web/main.tsx` is an upstream entry file.

## 10. Background runs hidden from every chat list

**What**: A bot's Look around, Tidy-up and the assistant's review/check runs get no agent row at all, so
they never list as chats in Activity, Agents, phone Recents, Active or Needs me.

**Why**: `fd25a633b1a` body: opening one "gave it a tab".

**How**: `src/main/bots/bot-background-run-records.ts` `isBotBackgroundRun` also checks `isReviewRun`
(`fork-assistant/assistant-review-queue`). New optional host dep `backgroundRun?: (sessionId) => boolean`
on `StructuredAgentSessionHostDeps` (`structured-agent-session-host-types.ts`), wired in
`bot-structured-session-wiring.ts`, passed through `structured-agent-session-host-assembly.ts` and
`structured-agent-session-runtime-contract.ts`; `structured-agent-session-host-status-feed.ts` treats a
background run like a retired tab (no row).

**Tests**: None added.

**Commits**: `fd25a633b1a`.

**Removals / upstream behaviour altered**: Upstream status feed hides more sessions.

**Gotchas**: Up next, live steps and Tidy-up memory writes read the session directly, not the row.

## 11. Assistant's own settings from the owner's phone

**What**: Always allow, What powers it, Quiet hours and limits and Routines can be changed from the phone.
Only the desktop window or the owner-marked, directly paired phone may call these methods.

**Why**: `bd1734a1fc8` body; PR #19 "An invariant test runs through the real dispatcher".

**How**: `src/main/runtime/rpc/methods/fork-assistant-settings-methods.ts` (`FORK_ASSISTANT_SETTINGS_METHODS`):
`bots.fork.assistantSettings`, `setAssistantAlwaysAllow`, `setAssistantToolFreeAgent`,
`setAssistantLimits`, `setAssistantRoutines`, `setAssistantFollowUps`, `checkAssistantProvider`,
`reviewAssistantChatsNow`. Params in `src/shared/fork-assistant/assistant-settings-params.ts`.
`src/main/fork-assistant/assistant-own-settings-gate.ts` (`ASSISTANT_OWN_SETTINGS_METHODS`,
`assertAssistantOwnSettingsCaller`, `ASSISTANT_OWN_SETTINGS_OWNER_ONLY`): allows `caller.kind === 'desktop'`
with owner/no scope, or a `paired-device` non-agent `mobile` scope marked as owner; refused before any
ask-first hold (`ask-first-commands.ts`). `rpc-call-context.ts`, `fork-gated-methods.ts`,
`runtime-rpc-mobile-bot-methods.ts`, `fork-bots-methods.ts`, `desktop-core-composition.ts` register them.
Side change: `browser-client-automation-dispatch-groups.ts` makes the in-app browser automation
dispatcher load only browser methods. Phone pages `mobile/src/bots/assistant-settings/*`: area 09.

**Tests**: `src/main/fork-assistant/assistant-own-settings-gate.test.ts`,
`src/main/browser/client-pages/execution/browser-client-automation-dispatch-groups.test.ts`.

**Commits**: `bd1734a1fc8`.

**Removals / upstream behaviour altered**: Browser automation dispatcher method set narrowed.

**Gotchas**: Relayed phones and headless servers must be refused; keep the gate before ask-first.

## 12. Main chat stays Working while its workers run

**What**: A coordinator chat shows Working (or Needs You when a worker waits) until all its workers and
subagents finish, on composers, agent lists, bot rows, session tabs and the desktop sidebar, including
workers in other workspaces.

**Why**: `03536431957` body.

**How**: `src/shared/fork-bots/chat-child-work.ts` (`mergeChatChildWork`, `backgroundTasksChildWork`,
`workerDockChildWork`, `agentRowsChildWork`, `agentListStatusShown`, `listedChildWork`);
`chatConditionWithChildWork` in `chat-condition-status.ts`. Desktop: `agent-list-busy-parents.ts`
(`createAgentListBusyParents`, refreshed in the Agents-list publisher's 250 ms flush),
`agent-pane-child-work.ts` (`useAgentPaneChildWork`, `notifyAgentPaneChildWork`), `agent-list-verdict-publisher.ts`,
`agent-list-verdict-tracker.ts`, `AppBackgroundServices.tsx` (publisher mounts only when a phone is paired or
orchestration lineage exists), `use-structured-native-chat-subagents.tsx`, `BotRow.tsx`, `BotRowActivityLine.tsx`,
`worktree-card-compact-agent-row.tsx`. Host: `session-tab-unread-projection.ts` and
`runtime-mobile-session-tab-contracts.ts` carry child work to phones; `agent-list-status.ts` gains child fields.

**Tests**: `chat-condition-status.test.ts`, `agent-list-verdict-tracker.test.ts`,
`use-structured-native-chat-subagents.performance.test.tsx`.

**Commits**: `03536431957`.

**Removals / upstream behaviour altered**: Upstream agent list verdict tracker refactored (net -50 lines).

**Gotchas**: Performance: rows subscribe per pane; do not read per render.

## 13. Get status

**What**: The chat model menu (desktop) and model sheet (phone) have "Get status" above Switch provider. It
sends a visible status-check message through the composer's normal send path (queued or steered), naming
the chat's goal if any. Shown only where the composer can send (never on worker chats).

**Why**: `e2f7d99fb1e`; `633637ad771`: it must not take the draft's images/files, and refusals must toast.

**How**: `src/renderer/src/components/fork-bots/fork-chat-status-prompt.ts` (`forkChatStatusPrompt(t, goal)`);
`native-chat-structured-user-action.ts` (`sendNativeChatStructuredUserText`,
`completeNativeChatStructuredUserAction`); `ChatSessionActionsMenu.tsx`; `ForkChatComposerContext.tsx`
exposes the sender; `use-native-chat-structured-composer-transport.ts` (onSettled refusal toast),
`use-native-chat-provisional-launch.ts` and `structured-agent-session-launch-message.ts` (keep text out of the
draft when start is pending/failed).

**Tests**: None added.

**Commits**: `e2f7d99fb1e`, `633637ad771`.

**Removals / upstream behaviour altered**: Upstream composer transport gains an own-text send path.

**Gotchas**: Never route through the draft.

## 14. Clearer, denser project tree

**What**: Workspaces sit one tree step inside their project header, title-only rows are 30px, the branch
line hides when it repeats the title, the children toggle is a quiet ghost chip (24px target), tree guides
are more visible, project groups get more space above than rows get between.

**Why**: `c1c5a7fae75`; `a50034dafc0` (sidebar tokens, AA contrast, pinned header must not jump);
`b33338dfd35`: "The design-system lint forbids restyling a Button's colours in place".

**How**: `virtual-rows.ts` (`WORKTREE_SIDEBAR_ROW_SPACING = 4`, `WORKTREE_SIDEBAR_SIBLING_SPACING = 2`,
`getWorktreeRowSpacing`, `shouldUseHeaderTopSpacing`, `estimateRenderRowSize`) shared by
`lineage-row-projection.ts`, `use-virtualizer.ts`, `use-row-geometry.ts`, `worktree-sidebar-drop-preview.ts`;
`indentation.ts`, `SectionHeader.tsx`, `worktree-card-surface.tsx`, `default-workspace-card.json`,
`WorktreeLineageToggle.tsx`; new `ghost-sidebar` variant in `src/renderer/src/components/ui/button.tsx`;
`main.css` guide colours.

**Tests**: `src/renderer/src/components/sidebar/worktree-list/rows/ProjectTree.fixture.tsx`,
`lineage-guides-fixture-preview.tsx`.

**Commits**: `c1c5a7fae75`, `a50034dafc0`, `b33338dfd35`.

**Removals / upstream behaviour altered**: Upstream sidebar row heights, spacing and indentation changed.

**Gotchas**: All upstream files with frequent churn; the gap between groups lives on the last row (not the
header) so sticky headers do not jump. Density (section 19) exempts pinned headers.

## 15. Suggested replies (Suggest next message)

**What**: Off-by-default host setting. After a person's turn ends cleanly and a reader is open, the host runs
one tool-free, timed (60 s), cancellable text-generation request and offers the reply on the
prompt-suggestion channel, marked as Orca's. Composers fill only an empty box, once, with a "Suggested
reply" line and Clear; untouched text is never saved as a draft. While on, agents' own suggestions are
suppressed. Worker chats, bot background runs, Orca/agent-sent turns and failed/stopped turns get none.

**Why**: `3f9a7b6d5d4`, `643ced5a836` bodies.

**How**:
- Settings (host-owned): `nativeChatSuggestNextMessage: boolean` (default false) and
  `nativeChatSuggestionModel: { agent: TuiAgent | null; model: string }` (default
  `SAME_AS_CHAT_SUGGESTION_MODEL`) in `src/shared/native-chat/settings/native-chat-suggested-replies.ts`,
  added to `global-settings-base.ts` and `host-owned-settings.ts`. `TOOL_FREE_SUGGESTION_AGENTS` (Claude,
  Pi, OMP, Jcode, Kimi), `isToolFreeSuggestionAgent`, `nativeChatSuggestionModelOptions`.
- Host: `src/main/native-chat/suggested-replies/structured-suggested-replies.ts`
  (`createStructuredSuggestedReplies`, `endsCleanTurn`, `SUGGESTED_REPLY_TIMEOUT_MS`),
  `suggested-reply-prompt.ts` (`buildSuggestedReplyPrompt`, `readSuggestedReplyText`),
  `src/main/runtime/agent-session/suggested-replies/structured-suggested-reply-runtime.ts`
  (`structuredSuggestedReplyDeps`, `cachedInstalledAgents`), wired in
  `runtime-structured-agent-session-bootstrap.ts`, `structured-agent-runtime-registrations.ts`,
  `structured-agent-session-host-mutation-wiring.ts`, `agent-session-prompt-suggestion-delivery.ts`.
  Agent-own suggestions gated in `structured-agent-setting-gates.ts`, `claude-structured-session-adapter.ts`.
  Text-generation path: `agent-generation-request.ts`, `source-control-agent-failure.ts`,
  `text-task-prompt-openings.ts` (Session History hides the opening). `structured-chat-naming-runtime.ts`
  refactored to share it.
- Renderer: `use-native-chat-suggested-reply.ts`, `NativeChatSuggestedReplyHint.tsx`,
  `NativeChatComposerField.tsx`, `native-chat-composer-draft-store.ts`; shared step logic
  `native-chat-suggested-reply-prefill.ts` (`nativeChatSuggestedReplyStep`, `withoutNativeChatSuggestedReply`).
  Settings UI `ChatSuggestedRepliesSetting.tsx` in Settings > Chat; web clients forward the settings via
  `web-suggested-reply-settings.ts`.

**Tests**: `src/main/native-chat/suggested-replies/structured-suggested-replies.test.ts`,
`structured-agent-session-read-transport-asks.test.ts`.

**Commits**: `3f9a7b6d5d4`, `643ced5a836` (review fixes).

**Removals / upstream behaviour altered**: Upstream agents' native prompt suggestions (Codex sampling, Claude)
are suppressed when the setting is on.

**Gotchas**: Each run gets a private temp folder; `/clear` and rewind cancel a run.

## 16. Row menus and long-press options everywhere

**What**: Desktop bot-chat rows and workspace-card agent rows offer the same chat action group as the phone's
long-press: Get status, Chat options, Switch provider, Handoff, Finalize. Picking status/options opens the
chat and performs the ask there.

**Why**: `b66098a5f5a` (PR #20 items 3, 5) "for parity". `8956ba1f300`: importing the dialogs into the lazy
workspace-card menu "made its first open slow (CI's agent-row menu test timed out)".

**How**: `ForkChatRowMenuItems.tsx` (`ForkChatRowMenuItems`, `ForkChatRowDialogHost`, dialogs lazy-loaded on
pick), `fork-chat-open-ask.ts` (`askForkChatOnOpen`, `useForkChatOpenAsk`, asks `'status' | 'options'`),
`use-structured-chat-open-ask.ts` (`useStructuredChatOpenAsk`, mounted in `NativeChatStructuredSession.tsx`),
`WorktreeAgentRowChatMenu.tsx` (`useWorktreeAgentRowChatMenu`, `agentRowChatTarget`), `BotChatRowMenu.tsx`,
and the workspace context menu files of section 8.

**Tests**: `worktree-card-agent-row-menu.test.tsx` (counts the leading chat action group),
`mobile/src/bots/MobileBotChatRows.test.tsx`.

**Commits**: `b66098a5f5a`, `8956ba1f300`.

**Removals / upstream behaviour altered**: Upstream workspace card context menu leads with a chat group when
opened from an agent row.

**Gotchas**: Keep dialogs lazy in that menu.

## 17. Working indicators animate; status always visible

**What**: Working rings and the chat condition badge spin (CSS keyframes, honour Reduce Motion). The chat's
status sits in the footer line, not the composer, and a narrow desktop composer no longer hides it in overflow.

**Why**: `25e5bb76341` (PR #20 items 1, 14): CSS keyframes "so WebKit resumes them".

**How**: `ChatConditionBadge.tsx`, `bot-preview-indicators.tsx`, `NativeChatComposerActions.tsx`; mobile web
shell styles in `config/scripts/build/mobile-web-app/mobile-web-app-page-styles.mjs` and
`build-mobile-web-app-bundle.mjs`; mobile files (area 09).

**Tests**: None added.

**Commits**: `25e5bb76341`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Phone web eager bundle budget was raised in PR #20 (area 15).

## 18. Provider switch keeps the chat; Copy, Edit and Retry on messages

**What**: Switching to another provider continues in a new record that shows the earlier messages above a
"Changed to ..." divider and seeds the new agent with full context without a reply about it. Messages get
Copy, Edit (go back and resend) and Retry on the latest reply, desktop and mobile.

**Why**: `4edcfec3fc8` (PR #20 items 11, 12). `a7e8ecb216d`: React Compiler rules.

**How**: Host: `fork-chat-earlier.ts` (`readChatEarlier`, `chatContextPrompt`, `chatTranscriptPath`,
`readRecordItems`), `fork-chat-seed-turn.ts` (`withChatSeed`), `fork-rewind-chat.ts`
(`rewindChatInNewRecord`), `fork-continue-with-model.ts` (`continueChatWithModel`, `readSwitchableChat`),
`fork-chat-continuation.ts`, `fork-switch-model.ts`, `fork-session-bot.ts`. RPC:
`bots.fork.readChatEarlier`, `bots.fork.rewindChat`. Shared: `fork-chat-earlier.ts`
(`EARLIER_CHAT_ROW_PREFIX = 'earlier:'`, `readForkChatEarlier`, `ForkRewindChatResult`),
`fork-chat-earlier-params.ts`, `fork-chat-redo.ts` (`isPersonsChatRow`, `chatRowBeforeReply`,
`latestChatReplyId`, `chatRowResendText`, `chatAgentGoesBackInPlace`), `took-over-notice.ts`,
`agent-session-rewind-request.ts`, `agent-session-continuation.ts`. Renderer: `use-fork-chat-earlier.ts`,
`ForkModelSwitchDivider.tsx`, `NativeChatRetryAction.tsx`, `use-native-chat-message-redo.ts`
(`useNativeChatMessageRedo`, `NativeChatMessageRedoContext`), `use-native-chat-rewind.ts`,
`NativeChatRowActionsProvider.tsx`, `NativeChatAssistantMessageRow.tsx`. Locale strings changed in all 11
upstream locale files.

**Tests**: `src/main/fork-bots/fork-chat-seed-turn.test.ts`.

**Commits**: `4edcfec3fc8`, `a7e8ecb216d` (try/finally moved to module function; phone busy reason via
`useMobileTranslation`).

**Removals / upstream behaviour altered**: Upstream rewind action and context menu rewired through the redo
hook; upstream locale strings for rewind changed.

**Gotchas**: Agents that cannot rewind in place use the new-record path (`chatAgentGoesBackInPlace`).

## 19. Compact / Normal / Comfortable density

**What**: A density setting next to text size scales row padding, gaps and heights in lists, settings and
chats while text keeps its size; persisted, follows into the mobile web shell, applied before first render.

**Why**: `194f96e74a4` (PR #20 item 17).

**How**: `src/shared/app-lifecycle/appearance/ui-density.ts` (`UiDensity`, `uiDensity?` settings key,
`normalizeUiDensity`, `UI_DENSITY_SCALE` 0.875/1/1.125); `global-settings-base.ts`;
`settings-update.ts`, `normalize-loaded-global-settings.ts`; `use-ui-density.ts` (`useUiDensity` sets
`root.dataset.density` and `--density-scale`), called in `use-document-appearance.ts`, `popout.tsx`,
`space.tsx`; `main.css` rescales Tailwind `--spacing` under `:root[data-density]` for the sidebar, settings,
task page and right sidebar, with `[data-density-fixed]` / sticky headers exempt; `UiDensitySetting.tsx`,
`AppearanceInterfaceSection.tsx`, `AppearanceChatSection.tsx`, search entries; chat appearance
`native-chat-appearance-style.ts`, `native-chat-row-height-estimate.ts`; `web-preference-normalization.ts`.

**Tests**: None added.

**Commits**: `194f96e74a4`.

**Removals / upstream behaviour altered**: Upstream spacing inside those regions now scales when density is not normal.

**Gotchas**: Absent `uiDensity` means normal, so old profiles are unchanged.

## Coverage

35 of 35 commits from areas file 08 referenced (checked by grepping each SHA in this file). Also documents the desktop half of `8322182ab96` (filed in areas file 15; §1a).

## Unverified

- `d02a18cf980`: exact styling props on `SidebarSectionHeader.tsx` not read.
- Which mobile files belong only to area 09 vs shared contract was judged from paths, not cross-checked with
  the area 09 writer.
- `runWithFinally` (named in `48d43fd9984`) is used in the renderer (for example
  `GoogleAccountsChoice.tsx`); its defining module was not traced.
