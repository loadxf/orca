# 08. Desktop and shared chat/bot UX (Dec 3-6)

> **Source of truth.** The commits named in each section are the authoritative record of this work. The
> proven way to rebuild it is the faithful cherry-pick replay described in the entry doc, sections 2.1-2.2.
> The **How** text below is a guide to what those commits do and why, for reviewing a replay or resolving a
> conflict. It is not a substitute for the commits.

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
- `AssistantNameTag({botId, className?})` returns null unless `useIsAssistant(botId)`; otherwise it renders
  a muted `text-2xs` span with `data-assistant-name-tag` and the string `fork.assistant.nameTag`
  ("Assistant"). `BotPickList` gains a `nameTag?: ReactNode` prop drawn after the truncated name;
  `BotSidebarEntry` gains `separatorAfter?: boolean`, a `role="separator"` 1px rule
  (`bg-worktree-sidebar-section-divider`) inside the entry's frame so it moves with the row while dragged.

**Per-commit notes**:

- `6f5f94822ae`: adds the `AssistantNameTag` component and the `fork.assistant.nameTag` string, mounts it in
  seven desktop bot lists (`BotGroupMemberRow`, `BotGroupReplyPicker`, `BotGroupRow`, `BotRow`,
  `BotSearchResultRow`, `HandToBotFlow`, `BotItemsFilter`), adds a `nameTag` slot to `BotPickList`, and
  adds `separatorAfter` to `BotSidebarEntry` (carried through `SidebarBotsSection`) so the sidebar draws a rule under the assistant.
- `8ed5376be29`: in `ForkHandoffBotDialog.tsx` the local bots are reordered so the bot whose id equals
  `assistantBotId` comes first, each radio row shows `AssistantNameTag`, and a separator follows the
  first row when it is the assistant and other bots exist; the phone handoff sheet gets the same order.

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

- Shared types, `src/shared/fork-bots/fork-chat-actions.ts`:
  - `ForkSwitchChatModelParams = {sessionId (8-128 chars), agent?: one of BOT_AGENTS, launch?: BotLaunchSchema,
    query?: string 1-120}`.
  - `ForkSwitchChatModelResult` is `{kind: 'in-place' | 'switched', sessionId, workspaceId, agent, model?, label}`
    (`'switched'` also carries `previousSessionId`) or `{kind: 'unmatched'}`.
  - `ForkHandoffChatParams = {sessionId, targetBotId?, targetBotName? (1-128), note? (max 4000)}`;
    `ForkHandoffChatResult` is `{kind: 'handed-off', sessionId, botId, botName, folderWorkspaceId}` or
    `{kind: 'unmatched'}`.
- Natural-language parsing, `src/shared/fork-bots/chat-nl-commands.ts` `parseChatNlCommand(raw)`:
  - Returns null when the trimmed text is empty, longer than `MAX_NL_COMMAND_LENGTH` (160) or has a newline.
  - Tries `HANDOFF_PATTERN` first: optional "please", then `hand off|handoff|transfer|pass`, optional "this/the
    chat/session", "to <bot>", then an optional `:`, `;`, `-` or "and" followed by a note. A leading `@` is
    stripped; the bot name must be 1-64 chars. Result `{kind: 'handoff', targetBot, note?}`.
  - Then `SWITCH_PATTERN` ("switch|change|swap [the model|provider|agent] to X") and `USE_MODEL_PATTERN`
    ("use model X"); target at most 80 chars; result `{kind: 'switch', target}`.
  - `normalizeToken` lowercases and maps non-alphanumerics to spaces for every comparison.
  - `matchHandoffBotTarget` takes an exact bot-name match, else a prefix match only when exactly one bot matches.
  - `matchSwitchModelTarget(target, SwitchModelCandidate[])` tries in order: an exact match on a model's value,
    label, or "agentLabel label"; a name in `AGENT_ALIASES` (for example neon/gemini/agy to antigravity, openai
    to codex), picking a model that contains the query, else the agent alone; an agent id or label equal to the
    query; all query words found in "agent agentLabel value label" (first hit wins); a `MODEL_FAMILY_AGENTS`
    token (opus/sonnet/haiku/fable to claude, gpt/o3/o4/sol/terra/luna to codex, neon and gemini to antigravity). Otherwise null.
- Host switch, `src/main/fork-bots/fork-switch-model.ts` `switchChatModel({runtime, catalog}, caller, request)`:
  1. `assertForkOwner` refuses any caller that is not the owner; `readSwitchableChat` refuses a missing chat, a
     chat whose `executionHostId` is not local, or one with a `wslDistro`.
  2. With no `agent` but a `query`, `buildSwitchCandidates` walks each agent from `hostBotAgentChoices`, merging
     seed models from `getAgentSessionOptionCatalog(agent)` with live ones from
     `host.readModelCatalog({agent, sessionId, savedOnly: true})` (live wins on the same id). No match returns
     `unmatched`.
  3. Same provider as `record.provider`: for each pick (model first, then the other `launch.options` keys) it
     calls `host.setOption({callerKey: 'fork:switch-model'}, {envelope, key, value})`. The envelope carries
     `sessionId`, a fresh `clientOperationId` from `mintAgentSessionOperationId`, an `expectedRuntimeFence`
     re-read for each write, and `payloadFingerprint = structuredAgentSessionPayloadFingerprint({method:
     'agentSession.setOption', sessionId, fields: {key, value}})`. A write that returns `!ok` throws its refusal.
  4. Another provider: `buildFullChatContinuationPrompt(runtime, id, undefined, CHAT_SEED_CLOSING)` (that is
     `chatContextPrompt` plus `chatTranscriptPath`), then `continueChatWithModel` (section 18).
- Host handoff, `src/main/fork-bots/fork-handoff-chat.ts` `handoffChatToBot`: owner-only. The target is found by
  `targetBotId` (missing throws `bot_not_found`) or by `matchHandoffBotTarget(targetBotName,
  runtime.bots.list())` (missing returns `unmatched`). The extra prompt text is "This session was handed off to
  you (<name>). Review the full context above and pick up seamlessly." plus "Owner note: ..." when a note was
  given, passed to `buildFullChatContinuationPrompt`. Then: `startBotSession` with a new `randomUUID`,
  `setUserConversationName(title, 'rename')`, `fileHandoverChat` when `readBotChatProject` found a filing, and
  `sendAgentTurn` with `callerKey 'fork:handoff-chat'`, body `{...botMessageBody(prompt), origin: 'took-over',
  tookOver: {workspace: title}}`, `delivery: 'queue'`. A refused send or `dispatchState 'rejected'` throws.
- RPC, `src/main/runtime/rpc/methods/fork-bots-continue-methods.ts` (`FORK_BOTS_CONTINUE_METHODS`, all
  `permission: 'workspace'`): `bots.fork.switchChatModel` and `bots.fork.handoffChat`, also listed for phones
  in `runtime-rpc-mobile-bot-methods.ts`; params in `rpc-params-catalog.generated.ts`.
- Renderer:
  - `NativeChatSessionOptionPickers.tsx` (upstream model picker) puts `ChatSessionActionsMenu` at the head of
    the model popover: Get status (only when `sendText` exists, section 13), "Switch provider...", "Handoff to
    bot...", and Finalize (section 8). `ForkChatActionDialogs` mounts the chosen dialog
    (`ForkChatActionDialogKind = 'switch' | 'handoff' | null`) and passes `currentModel` = the model option's
    `fallbackModel ?? kind.currentValue`.
  - `ForkSwitchModelDialog` reads `bots.fork.continueWithModelLimit`; when that says `onlyClaude`, only claude
    is offered. The default agent is the chat's own agent, else the first choice; `launch.model` is preset to
    `currentModel` only for that same agent. It calls `switchChatModel` with `{sessionId, agent, launch?}` and a
    120 s timeout, and on `'switched'` opens the new session with `activateAiVaultStructuredSession`.
  - `ForkHandoffBotDialog` lists the host's local bots (assistant first, see section 2) plus a note field,
    sends `targetBotId` with a 120 s timeout, then calls `openBotSession`.
  - `tryHandleForkChatNlCommand({text, sessionId, target})` (`fork-chat-nl-dispatch.ts`) sends `{sessionId,
    query}` or `{sessionId, targetBotName, note?}` with a 120 s timeout. It returns false on `unmatched`, so the
    text goes out as a normal message; an error shows a toast and returns true.
    `use-native-chat-structured-composer-send.ts` calls it only when there is no host command, no attachment
    and a `structuredTransport.sessionId`; when handled, the draft is consumed.
  - `ForkChatComposerContext` (`ForkChatComposerProvider`, `useForkChatComposerContext`) supplies `{sessionId,
    target, agent, worktreeId?, condition, isWorking, onArchived?, sendText?, goal?}` to composer controls.
- Phone sheets (`MobileChatSessionActionsSheet.tsx`, `MobileForkChatActionBodies.tsx`,
  `mobile-switch-providers.ts`; provider tabs, prefetch and cache from `ead92ecf08d`): area 09.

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

- Shared, `fork-chat-actions.ts`:
  - `ForkFinishChatParams` and `ForkUnarchiveChatParams` are both `{sessionId}`. `ForkFinishChatResult` is
    `{outcome: 'still-open', sessionId, items: string[], reply}` or `{outcome: 'archived', sessionId}`.
  - `FINISH_REVIEW_PROMPT` (six lines) tells the agent to review ONLY this chat's history, compare what was
    asked with what was done in this chat, update its memory files (MEMORY.md), and reply with nothing but a
    "Still Open" heading followed by `- <item>` lines, or the single token `FINISH_COMPLETE_SENTINEL =
    'ALL_COMPLETE'`.
  - `finishReviewReplyOf(end: FinishReviewTurnEnd)` throws, in order: `'timed_out'` -> `finish_timeout`;
    `{unavailable}` -> `finish_review_failed`; outcome `cancellation` or `superseded` -> `finish_stopped`; any
    outcome other than `success` -> `finish_review_failed`; an empty message -> `finish_review_failed`. Else it
    returns the trimmed reply.
  - `parseFinishReviewReply(reply)` returns `complete` for an empty reply, the sentinel (backticks stripped),
    anything matching `/^all_complete\b/i`, or "nothing ... open" with no heading. Otherwise it finds the line
    matching `/^#*\s*still\s+open\s*:?$/i`, strips `-`, `*`, `•`, `1.` or `1)` from the lines after it and drops
    "none". Items left -> `still-open`; none -> `complete`. When the reply has no "Still Open" heading,
    every non-empty line is treated as an item.
- Host, `src/main/fork-bots/fork-finish-chat.ts` `finishChat(runtime, caller, sessionId)`:
  1. Checks in order: `assertForkOwner`; the module `inFlightFinishes` set (`finish_in_progress`); the record
     exists (`chat_not_found`); `chatIsIdle(host, id)`, else `CHAT_BUSY` (`chat_still_working: ...`).
  2. `runFinishReviewTurn` starts `watchBotTurnEnds(host)` before sending, then calls `sendAgentTurn` with
     `callerKey 'fork:finish-chat'`, body `{...botMessageBody(FINISH_REVIEW_PROMPT), origin: 'card-answer'}`,
     `delivery: 'queue'`, and an async `beforeRun` admission that throws `CHAT_BUSY` when `currentWork` is
     `working()`, `owesAnySend()` or `hasActionablePrompt()`, or when a queued card passes
     `isUnsettledQueuedMessage`. `send-agent-turn.ts` was changed so `beforeRun` may return a Promise.
  3. If the send came back `queued`, the card is withdrawn (`agentSession.queuedMessageDelete`, via
     `withdrawQueuedReview`) and the call throws busy; a refused or rejected send throws.
  4. The turn end is matched by `{sessionId, clientMessageId, fingerprint: agentSessionSendBodyFingerprint}`
     and raced against `FINISH_REVIEW_TIMEOUT_MS = 180_000`; on timeout or `unavailable` the queued card is
     withdrawn. A `still-open` verdict is returned as is; `complete` runs `archiveChatSession`.
- Archive, `src/main/fork-bots/fork-chat-archive.ts`: fork-store kind `chat-archive`, keyed by the canonical
  chat id (`createChatOrcaSessionIdResolver`), value `{archivedAt, sessionId}` checked by `isStoredArchive`.
  `isChatArchived` / `listArchivedChatIds` return false / empty with no active store. `archiveChatSession` is
  owner-only: a bot's home chat (its `chatSessionId`) is reset with `runtimeBotChats(runtime).reset(botId)`,
  any other chat is closed with `closeBotSession`; then `archiveChatRecord`, which ends with
  `notifyForkBotsChanged`. `unarchiveChatSession` deletes both the chat-id and session-id keys.
  `src/main/bots/bot-chat-tree-base.ts` drops a row when `isChatArchived(row.id)`; `fork-bots-settings.ts`
  exposes `archivedChatIds` and `chatProjects` (types in `fork-bots-settings-types.ts`;
  `listBotChatProjectsFromStore` split out of `bot-chat-projects.ts`).
- RPC: `bots.fork.finishChat`, `bots.fork.unarchiveChat` (`permission: 'workspace'`) in
  `fork-bots-continue-methods.ts`.
- Hidden send (`ead92ecf08d`); the marker is `body.origin === 'card-answer'`:
  `latestStructuredAgentSessionUserItem(items, asked)` in `structured-agent-session-latest-request.ts`
  skips it when called with `asked` true (default false); `JOURNAL_SHOWN_PROMPT_ROWS` in `journal-async-question-index.ts` is the same rule in SQL, used by
  `journal-sql-status-items.ts` and `journal-sql-lifecycle-reads.ts`; the refusal in `agent-session-rewind.ts`,
  `native-chat-rewind-eligibility.ts` and `queued-message-edit.ts` exclude it. `native-chat-quiet-turn-rows.ts`
  logic moved to shared `nativeChatBotIntroTurn`
  (`src/shared/native-chat/transcript/turns/native-chat-bot-intro-turn.ts`), read by desktop and mobile.
- Renderer:
  - `useFinishChatAction({target, sessionId, onArchived?})` (`use-finish-chat-action.ts`, renamed from
    `ChatFinishPill.tsx`) keeps a module `inFlight` set keyed by `JSON.stringify([target, sessionId])`, so a
    second pick is dropped. It shows `toast.loading('Finalizing…')` at once, calls `bots.fork.finishChat` with a
    190 s timeout, then turns the same toast into "Chat finalized and archived" (then `onArchived`) or "Still
    open ({{count}})".
  - Bot chat rows (`BotChatTreeGroup`, `BotSidebarChats`, `ForkProjectChatsVirtualRow`) offer Finalize only
    when the chat is not closed, has no `run`, its condition is `done` or `resolve`, `live === 'idle'` and
    `runningTotal === 0`; `BotChatRowMenu` then renders the item (`FinalizeChatMenuItem`).
  - Workspace card: the compact agent row sets `AGENT_ROW_FINALIZE_SESSION_ATTR` (`data-finalize-chat-session`)
    when its condition is done or resolve; `WorktreeContextMenuView` reads it with `agentRowFinalizeSession`
    on right-click, and `WorktreeContextMenuPopup` renders `FinalizeChatMenuItem` at the top
    (`worktree-context-menu-policy.ts` holds the attribute and reader).
  - `ChatSessionActionsMenu` shows Finalize only when the chat is not working.
- Phone long-press: area 09.

**Per-commit notes**:

- `39f6c5740f9`: deletes the unused `tooltip` string ("Review this chat for open items, update memory, and
  archive if complete") beside `action: "Finalize Chat"` in `fork-en.json`, since the pill that showed it is gone.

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

**Per-commit notes**:

- `fd25a633b1a`: the host's `isBotBackgroundRun` check now returns true when `botOfLook`, `botOfTidyUp` or
  `isReviewRun(sessionId)` matches, and the status feed hides a non-child session when `store.isSessionTabRetired(sessionId)` or the new
  `deps().backgroundRun?.(sessionId) === true`, so such runs never get an agent row.

**Tests**: None added.

**Commits**: `fd25a633b1a`.

**Removals / upstream behaviour altered**: Upstream status feed hides more sessions.

**Gotchas**: Up next, live steps and Tidy-up memory writes read the session directly, not the row.

## 11. Assistant's own settings from the owner's phone

**What**: Always allow, What powers it, Quiet hours and limits and Routines can be changed from the phone.
Only the desktop window or the owner-marked, directly paired phone may call these methods.

**Why**: `bd1734a1fc8` body; PR #19 "An invariant test runs through the real dispatcher".

**How**:

- Gate, `src/main/fork-assistant/assistant-own-settings-gate.ts`. `ASSISTANT_OWN_SETTINGS_METHODS` holds eight
  names: `bots.fork.assistantSettings`, `setAssistantAlwaysAllow`, `setAssistantToolFreeAgent`,
  `setAssistantLimits`, `setAssistantRoutines`, `setAssistantFollowUps`, `checkAssistantProvider`,
  `reviewAssistantChatsNow`. `assertAssistantOwnSettingsCaller(method, {caller, callerScope})` ignores other
  methods; for these it throws `ASSISTANT_OWN_SETTINGS_OWNER_ONLY` (`assistant_own_settings_owner_only: ...`)
  unless one check passes:
  - from the window: `caller.kind === 'desktop'` and `callerScope` is undefined or `{kind: 'owner'}`;
  - from a marked phone: `windowOwnerRuleOn()`, `caller.kind === 'paired-device'`, `caller.agent !== true`,
    `callerScope.kind === 'mobile'`, `callerScope.delegated !== true`, and `isYourDevice(caller.deviceId)`
    (`fork-pairing/owner-rule`).
    So relayed phones, paired computers, agents and windowless hosts (`orca serve`, orcad) are refused.
- Call order: `guardedRpcCallContext` in `rpc-call-context.ts` runs `assertLookAroundMayCall`, then
  `setForkCaller`, then `assertAssistantOwnSettingsCaller`; only after that come `assertAssistantActsAsItself`
  and the ask-first hold, so an agent's call is refused rather than queued for approval. The names are also
  entered in `ask-first-commands.ts` (as `reach`) and `fork-gated-methods.ts`; `assistant-read-guard.ts` marks
  `checkAssistantProvider` and `reviewAssistantChatsNow` app-only and adds the others to `NO_BOT_DATA_READS`;
  they are listed for phones in `runtime-rpc-mobile-bot-methods.ts` and spread into `fork-bots-methods.ts`.
- Methods, `src/main/runtime/rpc/methods/fork-assistant-settings-methods.ts`
  (`FORK_ASSISTANT_SETTINGS_METHODS`); each handler runs the gate again. `readOwnSettings()` returns
  `AssistantOwnSettings = {assistantBotId, alwaysAllow, toolFreeAgent, limits, routines, followUps,
  providerCheck}` from the existing desktop readers. `assistantSettings` (`permission 'workspace'`, no params)
  returns it; the writes (`settings-write`) each return `readOwnSettings()` afterwards so the phone shows what
  was stored. `setAssistantAlwaysAllow` merges `{[kind]: {on, only: params.only ?? saved[kind].only ?? []}}`;
  `setAssistantToolFreeAgent` -> `writeToolFreeAgent`; `setAssistantLimits` -> `writeAssistantLimits`;
  `setAssistantRoutines` -> `writeRoutines`; `setAssistantFollowUps` awaits `setFollowUps(runtime, on)`;
  `checkAssistantProvider` returns a `ProviderCheck` (two short chats, can take minutes);
  `reviewAssistantChatsNow` returns `{lines: await reviewNow(runtime)}`.
- Params, `src/shared/fork-assistant/assistant-settings-params.ts`, all `z.strictObject` (unknown fields
  refused): `AssistantSetAlwaysAllow {kind: 'send-outside' | 'shared-work' | 'delete' | 'change-bot' |
  'schedule', on, only?: up to 100 strings of 1-320 chars}`; `AssistantSetToolFreeAgent {agent: BOT_AGENTS |
  null}` (null = run on the assistant's own agent with no tools); `AssistantSetLimits {limits: {level 'off' |
  'suggestions' | 'messages', quietFrom, quietUntil (0-23), messagesPerDay, routineRunsPerDay,
  reviewRunsPerDay (0-1000)}}`; `AssistantSetRoutines {routines: {brief?, summary?, triage?, prep?: {on,
  hour?}}}`; `AssistantSetFollowUps {on}`. Listed in `rpc-params-catalog.generated.ts`.
- Side change: `startBrowserAutomation` in `desktop-core-composition.ts` now builds its `RpcDispatcher` with
  `methods: []` and `lazyGroups: browserClientAutomationLazyGroups()`, which wraps
  `LAZY_BROWSER_RPC_METHOD_GROUPS` so `matches` and `load` keep only `BROWSER_CLIENT_AUTOMATION_METHODS`. The
  commit's stated reason is that this dispatcher calls as the window.
- Phone pages `mobile/src/bots/assistant-settings/*`: area 09.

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

**How**: one value, `ChatChildWork = 'needs-you' | 'working' | null`, describes what a chat's live children
(workers and subagents) ask of it. Each surface computes it from the sources it can see, merges them, and lays
it over the chat's own condition. Commit `03536431957` adds it in four layers (shared rules, the desktop
busy-parent map, desktop consumers, host projection to phones); its mobile files (Recents status, the 10
newest main chats, long-press sheet) are area 09.

- Overlay rule, `src/shared/fork-bots/chat-condition-status.ts`:
  - `chatConditionWithChildWork(own, childWork)`: `'needs-you'` child work always wins and returns
    `'needs-you'`; `'working'` child work turns an own condition of `'done'` or `null` into `'working'`; any
    other own condition (`working`, `resolve`, `needs-you`) is kept. So a failed parent stays Resolve while its
    workers run.
  - `classifyActiveChatCondition(input)` gains `childWork?: ChatChildWork`. The old body moved to the private
    `activeChatOwnCondition` (pending prompt -> needs-you, etc.); the exported function now returns
    `chatConditionWithChildWork(activeChatOwnCondition(input), input.childWork ?? null)`.
- Source helpers, new `src/shared/fork-bots/chat-child-work.ts`:
  - `mergeChatChildWork(...parts)`: `'needs-you'` if any part is, else `'working'` if any part is, else null.
  - `backgroundTasksChildWork(view, live)`: reads the chat's "N agents" strip
    (`StructuredSessionBackgroundTasksView` fields `show`, `children`, `incomplete`). Null unless `live` and
    `view.show`. With `show` but no `children` roster -> `'working'`. Otherwise
    `agentChildWorkLiveness(children)`: `'waiting'` -> `'needs-you'`; any non-null liveness, or
    `view.incomplete` -> `'working'`; else null. `live` is required because a roster the stream no longer backs
    proves nothing still runs.
  - `workerDockChildWork(states, hasOpenApproval = false)`: an open approval -> `'needs-you'` (the host's dock
    never reports a worker waiting on the user, its approval does); any dock state `'needs-you'` ->
    `'needs-you'`; any state in `DOCK_LIVE` = {starting, running, saving, stopping, waiting, coordinator} ->
    `'working'`; failed and idle workers count as settled.
  - `agentRowsChildWork(states: AgentListStatus[])`: maps each through `classifyAgentDotCondition`; first
    needs-you wins, else working if any.
  - `agentListStatusShown(status, childWork)`: for a row's mark and words; needs-you child work shows the row as
    `'permission'`, otherwise `agentListStatusWithLiveChildren(status, childWork !== null)`. Counts keep the
    row's own status so nothing is counted twice.
  - `listedChildWork(verdict)`: `'needs-you'` when the desktop list's verdict has `childNeedsYou`, else null.
- `src/shared/agent-status/presentation/agent-list-status.ts`: `agentListStatusWithLiveChildren(status,
  childrenLive)` returns `'working'` when children are live and the status is in `FINISHED_STATUSES` = {done,
  idle, interrupted, unconfirmed}; a failure or a wait is left as is. The listed `AgentListVerdict` gains
  `childNeedsYou?: true` (a child waits; the child's own row carries the count).
- Busy-parent map (fork code; the logic was previously inline in the verdict tracker and was moved out):
  `src/renderer/src/components/activity/paired-clients/agent-list-busy-parents.ts`
  `createAgentListBusyParents()` keeps `runningPanes` and `askingPanes` (panes whose own
  `currentAgentState` is running, per `isRunningActivityState`, or is `'waiting'`/`'blocked'`), and the derived
  `busy` and `asking` parent sets. `refresh(thread, parentByChild, dirty, lineageChanged)` re-reads only the
  `dirty` panes; if neither set changed and lineage did not move it returns an empty set. Otherwise it
  recomputes both parent sets with `panesWithRunningChildAgents(set, parentByChild)` (which walks the
  child-to-parent map), collects every pane that entered or left either set into `moved`, adds those to
  `dirty`, and returns `moved`. Readers: `isBusy`, `isAsking`, and `childWork(paneKey)` = asking ->
  `'needs-you'`, busy -> `'working'`, else null.
- Verdict tracker, `agent-list-verdict-tracker.ts`: its own `runningPanes`/`busyPanes`/`refreshBusyPanes` and
  the local `FINISHED_STATUSES` were removed in favour of the map above. In `collect` the call order is
  `refreshLineage` -> `parents.refresh(sources.thread, parentByChild, dirty, lineageBefore !== parentByChild)`
  (result stored as `movedChildWork`) -> rebuild verdicts for `dirty`. A busy pane's verdict goes through
  `busyVerdict(verdict, parents.isAsking(paneKey))`: status via `agentListStatusWithLiveChildren(status, true)`,
  `clearable: false`, plus `childNeedsYou: true` when asking. `sameVerdict` also compares `childNeedsYou`. New
  exports: `childWork` and `movedChildWork()`.
- Publisher, `agent-list-verdict-publisher.ts`: `startPublisher(publish)`; each 250 ms flush
  (`PUBLISH_INTERVAL_MS`) collects, then calls `notifyAgentPaneChildWork(tracker.movedChildWork())`, then returns
  early when `publish` is false (nothing is sent to main). The component takes `{publish: boolean}`, registers
  `setAgentPaneChildWorkReader(started.childWork)` on mount and clears it on unmount; only a publishing
  instance becomes the module `publisher` and sends `publishListVerdicts(null)` on unmount. Effect deps are
  `[ready, publish]`.
- Mount gate, `AppBackgroundServices.tsx`: `publishAgentList = canPublishAgentList && hasPairedDevice`;
  `hasWorkerLineage` is true when `runtimeAgentOrchestrationByPaneKey` or `remoteAgentOrchestrationByHost` has
  any key (an O(1) `hasAnyKey` loop per store write). The publisher mounts when either is true, with
  `publish={publishAgentList}`, so a desktop with no phone pays for the list only while a dispatched worker
  exists.
- Per-pane subscription, new `agent-pane-child-work.ts`: a module `reader` plus a `Map<paneKey, Set<listener>>`.
  `useAgentPaneChildWork(paneKey | null)` is a `useSyncExternalStore` that subscribes under that pane key and
  reads `reader?.(paneKey) ?? null` (null key reads nothing). `notifyAgentPaneChildWork(keys)` wakes only those
  panes; `setAgentPaneChildWorkReader` wakes all. This is why rows never recompute per render.
- Desktop consumers:
  - `use-structured-native-chat-subagents.tsx` takes a new `hostOutage` argument and returns `childWork` =
    `mergeChatChildWork(backgroundTasksChildWork(background, live), live ? workerDockChildWork(dock states,
    any open worker approval) : null, live ? useAgentPaneChildWork(paneKey) : null)`, where `live =
    controller.status === 'ready' && hostOutage === null`. Dock states come from a new
    `useWorkerDockFeed(target, sessionId, isVisible, background.workerDock, false)` read (identities only);
    approvals from `useNativeChatPinnedWorkerApprovals(target, party)`.
  - `NativeChatStructuredSession.tsx` passes `hostOutage`, adds `subagents.childWork !== null` to the composer's
    `isWorking`, and passes `childWork` into `classifyActiveChatCondition`.
  - `ChatSessionActionsMenu.tsx` now shows Finalize only when `!isWorking && !chat.isWorking` (the composer
    context's `isWorking` includes child work), so a chat whose workers run cannot be finalized.
  - `worktree-card-compact-agent-row.tsx`: new prop `childAgentsState?: AgentDotState` (its most urgent live
    descendant, passed by `WorktreeCardAgents.tsx` as `children.signal`). Condition =
    `chatConditionWithChildWork(classifyAgentDotCondition(dotState), mergeChatChildWork(agentRowsChildWork(
    childAgentsState ? [childAgentsState] : []), useAgentPaneChildWork(sessionId !== null ? agent.paneKey :
    null)))`, which covers workers in other workspaces that this card's lineage never lists.
  - `useBotRowLine` (`BotRowActivityLine.tsx`) also returns `busy` (home status working/permission, a worker
    workspace working or waiting, or a non-subagent row working/blocked/waiting), surfaced by
    `useBotRowDetails`. `BotRow.tsx` row condition, in order: offline -> none; `status === 'permission'` or
    `details.needsYou` -> needs-you; `status === 'working'` -> none (the end mark says it); `details.busy` ->
    working; else `latestChatCondition ?? 'done'`.
- Host to phones, `session-tab-unread-projection.ts`: the helper now returns any listed verdict;
  `listedWorking(v)` = status `working` or `monitoring`; a tab is marked when `unread`, listed-working or
  `childNeedsYou`. Marked tabs get `unread`/`unreadAt` (only if unread), `listedWorking: true` and
  `childNeedsYou: true` as applicable; `sessionTabUnreadMarks` keys each mark as
  `${tab.id}:${unread ? sortAt : ''}:${w?}:${n?}`. Both terminal and agent tab types in
  `runtime-mobile-session-tab-contracts.ts` gain optional `listedWorking?: true` and `childNeedsYou?: true`.

**Tests**: `chat-condition-status.test.ts`, `agent-list-verdict-tracker.test.ts` (a waiting worker makes the
chat `childNeedsYou` and `childWork` `'needs-you'`; a finished one clears it and lists the chat in
`movedChildWork`), `use-structured-native-chat-subagents.performance.test.tsx` (new `hostOutage` and
`status: 'ready'` inputs).

**Commits**: `03536431957`.

**Removals / upstream behaviour altered**: The fork's Agents-list verdict tracker lost its inline busy-parent
logic (moved to `agent-list-busy-parents.ts`, net -50 lines in the tracker); the publisher now also runs
without a paired phone while worker lineage exists.

**Gotchas**: Performance: rows subscribe per pane through `useAgentPaneChildWork`; do not read the map per
render. A parent's rows must wake on `movedChildWork`, not on its verdict, because a failed parent's verdict
does not change when its worker ends.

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

**Per-commit notes**:

- `c1c5a7fae75`: this commit sets the grouped card offset so that workspaces sit one tree step
  (`GROUPED_CARD_TITLE_HEADER_LABEL_OFFSET = PROJECT_GROUP_HEADER_INDENT + 3`) inside the header, lowers `--worktree-lineage-title-center` from 19px to 15px for title-only
  cards, raises the guide mix from 22% to 30%, hides `identityInMeta` when the identity equals `trim(ws.title)`,
  turns the toggle from `outline` to `ghost-muted`, adds an 8px header top margin, and adds the fixture.
- `a50034dafc0`: moves the row, sibling and group gaps into one shared helper by adding
  `WORKTREE_SIDEBAR_ROW_SPACING = 4`, `WORKTREE_SIDEBAR_SIBLING_SPACING = 2` and
  `getWorktreeRowSpacing(compactLine, newCardStyle)` whose `after(next)` gives the last row before a header an
  8px group gap (0 for compact lines), `firstChild` 0 on compact or new-style cards, used by projection,
  virtualizer, row geometry and drop preview; also hides `folderInMeta` when it repeats the title.
- `b33338dfd35`: moves the toggle's sidebar-token text and hover classes into a new `ghost-sidebar` Button
  variant (`text-worktree-sidebar-foreground/75`, hover `bg-worktree-sidebar-foreground/8`) because the
  design-system lint forbids recolouring a Button in place; host headers use `WORKTREE_SIDEBAR_ROW_SPACING`.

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

- Settings, `src/shared/native-chat/settings/native-chat-suggested-replies.ts`; host-owned keys added to
  `host-owned-settings.ts` (with defaults) and `global-settings-base.ts`:
  - `nativeChatSuggestNextMessage: boolean`, default `false`.
  - `nativeChatSuggestionModel: {agent: TuiAgent | null; model: string}`, default `SAME_AS_CHAT_SUGGESTION_MODEL
    = {agent: null, model: ''}` (null agent = the chat's own agent; empty model = that agent's default).
    `NativeChatSuggestionModelSchema` is a strict zod object; `model` is trimmed, at most
    `NATIVE_CHAT_SUGGESTION_MODEL_ID_MAX_LENGTH` = 512 chars; `agent === null` normalises to the same-as-chat value.
  - `TOOL_FREE_SUGGESTION_AGENTS = ['claude', 'pi', 'omp', 'jcode', 'kimi']`, `isToolFreeSuggestionAgent`.
    `nativeChatSuggestionAgents(disabledTuiAgents)` keeps agents with the `dictationCleanup` capability that are
    tool-free and not disabled on the host. `nativeChatSuggestionModelOptions` puts a `'default'` entry
    (`NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL`) first unless the agent already lists a model with id `default`.
- Host core, `src/main/native-chat/suggested-replies/structured-suggested-replies.ts`
  `createStructuredSuggestedReplies(deps)` returns a status observer `(summary, options)` with `.cancel(sessionId)`.
  - State: `statuses` (last status per session, capped at `MAX_TRACKED_SESSIONS` = 512, oldest evicted, which
    also forgets its published flag), `runs` (one `AbortController` per session) and `published`.
  - Any status other than `idle` withdraws: abort the run, and publish `null` if something was published.
  - `endsCleanTurn(previous, summary, replay)` is true only when not a replay, `previous === 'working'`,
    `status === 'idle'` and `turnOutcome === 'success'`; then `suggest(sessionId)` runs.
  - `suggest` stops unless `enabled()`, `wanted(id)`, a record exists and the chat is allowed
    (`location.wslDistro === null`, not `isWorkerChat`, not `isBotBackgroundRun`). It aborts any earlier run and
    arms a timer of `timeoutMs ?? SUGGESTED_REPLY_TIMEOUT_MS` (60 000 ms) that aborts this one.
  - Call order: `readEndedTurn` -> `buildSuggestedReplyPrompt` -> `current()` check (not aborted, status still
    `idle`, still enabled) -> `generate` -> `readSuggestedReplyText` -> `current()` again -> publish
    `{id: randomUUID(), text, origin: 'orca'}`. Errors are logged (`logger.warn`, scope `suggested-reply`) and
    never thrown. `cancel` aborts and forgets the published flag without publishing.
- Prompt, `suggested-reply-prompt.ts` `buildSuggestedReplyPrompt`: uses only `user` ("Person") and `assistant`
  ("Agent") message entries; returns null unless there is a person message and the last entry is a reply.
  Limits `MAX_MESSAGES` 8, `MAX_MESSAGE_CHARS` 1500, `MAX_CONVERSATION_CHARS` 8000; a long reply keeps its tail
  with a leading "…", a long person message keeps its head with a trailing "…". Inclusion order: the person's
  latest message always, then the newest replies, then earlier messages while they fit; skipped replies become
  `Agent: …`. The text opens with `SUGGESTED_REPLY_PROMPT_OPENING` (in
  `src/shared/text-generation/text-task-prompt-openings.ts`, also in `TEXT_TASK_PROMPT_OPENINGS` so Session
  History hides these runs) and wraps the conversation in `<conversation>` tags. `readSuggestedReplyText` trims,
  strips a leading `person:`/`user:`/`me:` label and wrapping straight or curly quotes, then applies
  `readPromptSuggestionText`.
- Runtime deps, `src/main/runtime/agent-session/suggested-replies/structured-suggested-reply-runtime.ts`
  `structuredSuggestedReplyDeps(runtime)`:
  - `enabled` = `resolveHostOwnedSetting(..., 'nativeChatSuggestNextMessage')`; `wanted` =
    `host.mutations.suggestedReplies().wantsSuggestedReplies`.
  - `readEndedTurn` reads `agentReadPage(id, AGENT_READ_MAX_LIMIT)`, requires `latestTurn.turn.state ===
    'completed'`, finds the turn's opener with `turnAttribution(turnId, ...)` and `acceptedSendOfRow`, and
    requires it to be `typedInOrcaByPerson`; an opener that scrolled off the page is put first.
  - `generate` -> `generateSuggestedReply`; null when the chat is not on `LOCAL_EXECUTION_HOST_ID`. The writer
    agent is: the chosen agent if tool-free and enabled; else the chat's provider if tool-free, enabled and not
    in `CHAT_AGENTS_THAT_KEEP_TEXT_RUNS`; else the first tool-free agent that is installed, enabled and not in
    `CHAT_AGENTS_THAT_KEEP_TEXT_RUNS`; else none. The model is the chosen model only when the writer is the
    chosen agent, the chat's `record.options.model` only when the writer is the chat's provider, otherwise the
    agent's default (`suggestionAgent` and `suggestionParams` in `structured-suggested-reply-runtime.ts`), plus
    the default thinking level and any `agentCmdOverrides`.
  - Each run gets a private folder from `mkdtemp` under `getOwnedTempStagingRoot(tmpdir(),
    'orca-suggested-replies')`. Target: `chatNamingAgentTarget` for the chat's own agent, else
    `resolveGenerationTarget`; it must be local. It races `runGenerationRequest({operation: 'suggested-reply',
    shouldExecute})` against the abort signal, calls `cancelLocalGeneration` on abort, and always removes the
    folder (`rm`, `maxRetries` 3). `agent-generation-request.ts` marks `'suggested-reply'` as `toolFree`.
  - `cachedInstalledAgents` caches `detectInstalledAgents` for `INSTALLED_AGENTS_TTL_MS` (10 minutes).
- Wiring: `runtime-structured-agent-session-bootstrap.ts` builds `suggestReplies`, calls it from
  `onSessionStatusChanged` right after `nameChat`, and passes it as `suggestedReplies`;
  `structured-agent-runtime-registrations.ts` registers it. In `structured-agent-session-host-mutation-wiring.ts`
  `clearPromptSuggestion` (used by `/clear` and rewind) calls `suggestedReplies.cancel`, then publishes `null`.
  `structured-chat-naming-runtime.ts` was refactored to share the text-generation path
  (`source-control-agent-failure.ts` adjusted with it).
- Delivery, `agent-session-prompt-suggestion-delivery.ts`: `AgentSessionPromptSuggestion = {id, text, origin?:
  'orca'}`. A subscriber gets `showsSuggestedReplies` when its subscribe request has
  `capabilities.suggestedReplies === 1` (set in `structured-agent-session-subscribe-method.ts`);
  `wantsSuggestedReplies` is true when any subscriber has it. `publishAgentGuess` is ignored while the retained
  suggestion has `origin === 'orca'`, and a reader that shows Orca's replies receives an agent's guess as `null`.
- Agents' own guesses off while the setting is on: `structured-agent-setting-gates.ts` makes
  `nativeChatPromptSuggestions` false whenever `nativeChatSuggestNextMessage` is true;
  `ClaudeStructuredSessionAdapter.guessesAllowed()` reads that gate and pauses a running Claude through
  `syncClaudePromptSuggestionPause`.
- Renderer:
  - The read transport asks for `suggestedReplies` when the host reports
    `AGENT_SESSION_SUGGESTED_REPLIES_RUNTIME_CAPABILITY`. `native-chat-composer-send-state.ts` exposes
    `suggestedReply` only for an offer with `origin === 'orca'`, and only while the chat is not working, the
    composer is enabled, no send is out, there is no edit session and goal mode is off.
  - Shared `nativeChatSuggestedReplyStep(scopeKey, offer, draft, canFill)`
    (`native-chat-suggested-reply-prefill.ts`) keeps `{id, inserted}` per scope (up to 64 scopes). It fills an
    empty or untouched box once per offer id, returns `'clear'` when the offer goes away and the text is
    untouched, and never takes back text the person edited.
  - `useNativeChatSuggestedReply` computes `canFill = !blocked && !isComposing() && !input.disabled` (`blocked`
    = images attached or dictation running); on fill it writes the draft cache with `{unsaved: true}` and selects
    the text. `NativeChatSuggestedReplyHint` draws the "Suggested reply" line with Clear
    (`dismissNativeChatSuggestedReply`), mounted from `NativeChatComposerField.tsx`.
    `withoutNativeChatSuggestedReply` in `native-chat-composer-draft-store.ts` empties an untouched suggestion
    before returned text is appended, so it is never saved as a draft.
  - Settings UI `ChatSuggestedRepliesSetting.tsx` (Settings > Chat) reads and writes the picked host with
    `useHostSetting` and offers only that host's enabled tool-free agents; web clients forward both keys via
    `web-suggested-reply-settings.ts`.
- Phone composer, store and Computers > Chat settings: area 09.

**Per-commit notes**:

- `3f9a7b6d5d4`: adds the off-by-default Suggest next message host setting and model picker; the host runs a
  timed, cancellable text-generation request after a clean turn and publishes an Orca-marked reply on the
  prompt-suggestion channel, and desktop and phone composers fill an empty box with a Clear hint.
- `643ced5a836`: review fixes that suppress agents' own guesses while the setting is on, restrict writers to
  tool-free agents with an installed-agent fallback, read the opener by turn id, make `/clear` and rewind cancel
  a run, give each run a private temp folder, forward settings from web clients, extend the composer skip rules,
  keep untouched suggestions out of drafts and hide the prompt opening in Session History.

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

**How**: commit `b66098a5f5a` is mostly phone work (long-press sheets on every mobile list; area 09). Its
desktop half is about 500 changed lines in ten renderer files, built from three pieces: a shared item group, a
one-shot "ask on open" channel, and two mount points.

- Item group, `src/renderer/src/components/fork-bots/ForkChatRowMenuItems.tsx`
  `ForkChatRowMenuItems({kind, sessionId, worker, open, onDialog})`:
  - `kind: 'dropdown' | 'context'` picks `DropdownMenuItem` or `ContextMenuItem`, so the same group serves the
    ⋯ menu and the right-click menu.
  - When `worker` is false it renders Get status (`Activity` icon, `fork.getStatus.menuItem`) and Chat options
    (`SlidersHorizontal`, `fork.chatOptions.menuItem`). Each calls `askForkChatOnOpen(sessionId, 'status' |
    'options')` and then `open()` (open the chat as a row click does). A worker's chat has no composer, so these
    two are omitted for workers.
  - Always renders Switch provider (`ArrowLeftRight`, `fork.switchModel.menuItem`) and Handoff to bot
    (`Forward`, `fork.handoffBot.menuItem`), which call `onDialog('switch' | 'handoff')`.
- Dialog host, same file, `ForkChatRowDialogHost({dialog, sessionId, target, agent, worktreeId?, onClose})`:
  renders nothing for a null dialog; otherwise `ForkSwitchModelDialog` (with `currentAgent = agent`,
  `worktreeId` for agents that list models per workspace) or `ForkHandoffBotDialog`, inside `React.Suspense`.
  `onOpenChange(false)` calls `onClose`. The dialog sits in a `<span className="contents">` that stops
  click, keydown, focus, blur and contextmenu propagation, because React bubbles portal events to the row,
  whose click and Enter open the chat. The dialog state lives in the row component, so it outlives the menu.
  Since `8956ba1f300` both dialogs are `lazyWithRetry` imports (reload keys `fork-handoff-bot-dialog` and
  `fork-switch-model-dialog`), loaded only when picked.
- Ask channel, `src/renderer/src/components/fork-bots/fork-chat-open-ask.ts`:
  - Module state `pending: {sessionId, ask: 'status' | 'options', at} | null` plus a listener set.
    `askForkChatOnOpen(sessionId, ask)` replaces any earlier pending ask (newest wins) and notifies.
  - `useForkChatOpenAsk(sessionId, run)` reads the pending ask for this session with `useSyncExternalStore`,
    and after every render (an effect with no deps) checks it is still the current pending ask: older than
    `ASK_TTL_MS` (30 000 ms) -> drop it, so an open that never landed (offline host, closed tab) cannot fire
    on a later visit; else call `run(ask)` and drop it only when `run` returns true. A false return means "not
    ready yet"; the ask waits for a later render.
- Chat side, `src/renderer/src/components/native-chat/pane/actions/use-structured-chat-open-ask.ts`
  `useStructuredChatOpenAsk(pane, controller, transport, setOptionPickerRequest, state)`:
  - Returns false (wait) unless `state.ready` and `state.viewKind` is `'ready'` or `'empty'`.
  - `'status'`: `sendNativeChatStructuredUserText(pane.agent, transport, forkChatStatusPrompt(t, state.goal),
    onFail)` (the same send the model menu's Get status uses, section 13; failure toasts
    `fork.getStatus.failed`), then true.
  - `'options'`: waits until `controller.optionSnapshot` has an option with `category === 'model'`, then calls
    `setOptionPickerRequest({id: 'model', consume: () => setOptionPickerRequest(null)})`, which opens the
    chat's model menu, then true.
  - Mounted in `NativeChatStructuredSession.tsx` with `ready = props.isVisible && composerShown && !hostHeld &&
    install.slot.kind !== 'install'`, `viewKind = viewState.kind`, `goal =
    controller.threadGoal?.goal?.objective`.
- Bot chat rows, `src/renderer/src/components/bots/BotChatRowMenu.tsx`: `BotChatMenuItems` gains `onDialog` and,
  for a chat that is not `closed`, renders `ForkChatRowMenuItems` with `worker={false}`, `open={onOpen}` and
  `sessionId = botChatSessionId(chat)` (`chat.liveSessionId ?? chat.chatId`, the session running the chat now;
  the existing delete path uses the same helper). Order: Open, the chat group, Finalize (section 8), Delete.
  Both the context-menu and ⋯ dropdown wrappers keep `const [dialog, setDialog] =
  useState<ForkChatActionDialogKind>(null)` and render `BotChatActionDialog` beside the menu, which passes
  `target = botTarget(bot)`, `agent = bot.agent` and `worktreeId = folderWorkspaceKey(bot.folderWorkspaceId)`.
- Workspace card agent rows:
  - `worktree-context-menu-policy.ts` adds `AGENT_ROW_CHAT_SESSION_ATTR = 'data-agent-row-chat'`,
    `AGENT_ROW_CHAT_AGENT_ATTR = 'data-agent-row-chat-agent'`, `AgentRowChat = {sessionId, agent}`, and
    `agentRowChat(target)`, which finds the closest element carrying the session attribute and returns both
    values, or null when either is missing.
  - `worktree-card-compact-agent-row.tsx` sets those attributes whenever the row has a `sessionId` (agent =
    `agent.agentType`), next to the existing Finalize attribute.
  - `WorktreeContextMenuView.tsx` stores `rowChat = fromAgentRow ? agentRowChat(event.target) : null` on
    right-click and passes it to the popup.
  - `WorktreeContextMenuPopup.tsx` calls `useWorktreeAgentRowChatMenu(model.worktree.id, rowChat)` and renders
    `chatMenu.items` first, then a `DropdownMenuSeparator` when items exist, and `chatMenu.dialog` outside the
    menu content.
  - `src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeAgentRowChatMenu.tsx`:
    `agentRowChatTarget(sessionId)` reads the store once (not a subscription) and returns
    `structuredAgentSessionTargetForTab(state, tab)` for the tab whose pane key is `chatPaneKey(sessionId)`, or
    null when this window has no tab of that chat (then no items render). `useWorktreeAgentRowChatMenu` keeps
    `{kind, chat, target}` dialog state and returns `{items, dialog}`. Its `AgentRowChatItems` decides
    `worker = useHostWorkerChat(target, sessionId) || selectVisibleAgentOrchestration(s)[paneKey] !==
    undefined` (the same test the chat itself uses), renders `ForkChatRowMenuItems kind="dropdown"`, and opens
    the chat with `activateWorktreeAgentPane(worktreeId, chatPaneAddressTabId(sessionId), paneKey, undefined,
    {revealInSidebar: false})`.

**Per-commit notes**:

- `8956ba1f300`: replaces the static imports of `ForkHandoffBotDialog` and `ForkSwitchModelDialog` in
  `ForkChatRowMenuItems.tsx` with `lazyWithRetry` imports inside `React.Suspense`, because pulling them into the
  lazy workspace-card menu chunk made its first open slow; `worktree-card-agent-row-menu.test.tsx` now counts
  the chat action group the menu leads with.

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

**How**:

- Chain store, `src/main/fork-bots/fork-chat-continuation.ts`: fork-store kind `chat-continued-from` holds
  `ChatContinuation = {from, at, switched?: ForkModelSwitch, cut?: string}`, written by
  `recordChatContinuation(store, id, from, note)`. `readChatChain` walks links oldest first up to
  `MAX_CHAT_RECORDS - 1` (`MAX_CHAT_RECORDS` = 12) and reports `whole: false` when the chain is longer or loops.
  Kind `chat-continuation-seed` holds the hidden context string (`recordChatSeed` / `readChatSeed` /
  `dropChatSeed`); `dropChatContinuation` drops the seed too. `isContinuedChat` is false while the fork store is
  not loaded. `fork-session-bot.ts` follows the chain to find the creating bot and throws
  `fork_chat_chain_unreadable` past `MAX_CHAT_RECORDS` hops.
- Switch, `continueChatWithModel` (`fork-continue-with-model.ts`): refuses when `!chain.whole` or the chain
  already has `MAX_CHAT_RECORDS - 1` links. `request.prompt` became optional; without it the host builds the
  seed with `chatContextPrompt(host, record, {title, closing: CHAT_SEED_CLOSING, transcriptPath})`. New request
  fields `cut?` and `carryQueued?` (default true). It records the link as `{cut}` for a step back or
  `{switched: {fromAgent, agent, model?}}` for a switch, then records the seed. It no longer sends a
  `took-over` turn (the old `sendContinuation` was removed). `fork-switch-model.ts` builds its prompt through
  `chatContextPrompt` with `CHAT_SEED_CLOSING` and no "Continue seamlessly" line, and the RPC handler drops any
  client `prompt` so the host always builds it. `CHAT_SEED_CLOSING` (`src/shared/fork-bots/fork-chat-seed.ts`)
  tells the agent not to summarise the earlier chat, mention the hand-over or redo finished work.
- Seed delivery, `fork-chat-seed-turn.ts` `withChatSeed(context)`: wraps `turnContext.plan` and `launchUpdate`
  (wired in `fork-agent-settings-wiring.ts` as `withChatSeed(withAgentRules(...))`). When a seed exists the
  plan text becomes `${seed}\n\n${plan.text}` (or the seed alone); the seed is dropped in the plan's `given`
  callback, so it is delivered at least once. An unreadable seed logs a warning and leaves the plan unchanged.
  The agent therefore gets full context with the next real message and does not reply to the context itself.
- Earlier rows, `src/main/fork-bots/fork-chat-earlier.ts`: `readRecordItems(host, id, cut?)` reads the
  journal's `continuationContext` items before `cut`. `chatContextPrompt` projects every record with
  `projectSavedChatContextItems` into `buildAgentSessionContinuationPrompt` (`'full'` when a transcript path
  exists, else `'focused'`); `earlierTranscriptsNote` lists transcript paths of records switched without a cut,
  placed before the closing. `chatTranscriptPath` uses `host.continuationContext` and returns a path only for
  status `current`. `readChatEarlier` returns `{messages: []}` with no links; otherwise it projects each record,
  adds a divider row after each `switched` link (`orcaNotice: 'took-over'`, `tookOver.continued`), and keeps
  the last `MAX_EARLIER_ROWS` = 400. Earlier rows get ids `earlier:<record>:<rowId>`
  (`EARLIER_CHAT_ROW_PREFIX`, shared `fork-chat-earlier.ts`) and negative `journalPosition.sequence`. Divider
  text (`took-over-notice.ts`, `ForkModelSwitchDivider.tsx`): "Changed to {agent · model}, from {fromAgent}",
  with display names.
- Rewind in a new record, `fork-rewind-chat.ts` `rewindChatInNewRecord`: `assertForkOwner`,
  `readSwitchableChat`, requires `isBotAgent(provider)`; finds `itemId`, and with `resend` steps back to the
  person's message (no `origin`, `from` or `command`). Calls `continueChatWithModel` with the same agent, model
  and options, a `cut`, a prompt from `chatContextPrompt` cut at that message and `carryQueued: false`; with
  `resend` it then `sendAgentTurn`s the text with `delivery: 'queue'`. Returns `ForkRewindChatResult =
  {sessionId, workspaceId, blocks, resent}`.
- RPC, `fork-bots-continue-methods.ts`: `bots.fork.readChatEarlier {sessionId (8-128)}` checked by
  `assertForkReadsChat`; `bots.fork.rewindChat {sessionId, itemId (1-512), resend?}`. Params in
  `fork-chat-earlier-params.ts`; `agent-session-rewind-request.ts` and `agent-session-continuation.ts` gained
  the matching fields.
- Shared row rules, `src/shared/fork-bots/fork-chat-redo.ts`: `isPersonsChatRow` = a user transcript row with
  no `from`, notice, command, automation, asker, unsent or queued flag, and not an earlier row;
  `chatRowBeforeReply` finds the person's message a reply answers; `latestChatReplyId` is the newest assistant
  text row, or null if a person's row is newer; `chatRowResendText` returns text only when every block is
  text; `chatAgentGoesBackInPlace` is true for `claude` and `codex` (called by mobile).
- Renderer:
  - `useForkChatEarlier` caches one `readChatEarlier` promise per session (dropped on error so the next open
    retries) and puts earlier rows first only once the chat has loaded its own first row (`status === 'ready'
    && !hasOlder`).
  - `useNativeChatMessageChain` (from `use-native-chat-structured-session-controller.ts`) treats the chat as
    busy while working, a send is out, prompts are pending or a rewind is pending.
  - `useNativeChatMessageRedo` (`NativeChatMessageRedoContext`, provided via `NativeChatRowActionsProvider.tsx`):
    when the agent can rewind in place and the row is eligible with resendable text, Retry calls
    `requestResend`, which runs `rewind.request({keepMessage: true, onDone})`; `onDone` queues `{sessionId,
    itemId, text}` and the text is sent once the row is gone and the chat is idle. Otherwise it calls
    `bots.fork.rewindChat` (timeout `REWIND_IN_NEW_RECORD_TIMEOUT_MS` = 120 000 ms); `carryComposer` copies the
    old draft to the new chat and returns the message to the composer unless `resent`; then it opens the new
    session, toasting failures. When the host supports rewind but no in-place surface exists, it builds a
    fallback Edit surface from the person's rows.
  - `NativeChatRetryAction` (RotateCcw) renders on the latest reply when it is not an earlier row, `redo` is not
    busy and the reply is `retryable`; mounted in `NativeChatAssistantMessageRow.tsx`. `NativeChatRewindAction`
    becomes Edit (Pencil), hidden while `disabledReason` is set (`use-native-chat-rewind.ts`).
  - Copy: no desktop Copy change was found in this file set; whether Copy already existed upstream was not
    checked (see Unverified).
- Locale strings for rewind/Edit changed in all 11 upstream locale files. Phone pieces
  (`use-mobile-native-chat-chain.ts` and others): area 09.

**Per-commit notes**:

- `4edcfec3fc8`: a provider switch now continues in a new record whose earlier rows show above a "Changed to"
  divider while a hidden seed rides the next turn instead of a takeover turn; adds Edit and Retry, a new-record
  rewind for agents that cannot go back in place, and the `readChatEarlier` and `rewindChat` RPCs.
- `a7e8ecb216d`: moves the desktop new-record rewind's try/catch into the module function `rewindInNewRecord`
  so the redo hook compiles under the React Compiler, and makes the phone's Edit busy reason use
  `useMobileTranslation` so it follows a language switch.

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

**How**:

- Setting, `src/shared/app-lifecycle/appearance/ui-density.ts`: `UiDensity = 'compact' | 'normal' |
  'comfortable'`; optional settings key `uiDensity?` (added to `global-settings-base.ts`; absent means normal).
  `normalizeUiDensity(value)` returns `'compact'` or `'comfortable'` when given exactly that, else `'normal'`.
  `UI_DENSITY_SCALE = {compact: 0.875, normal: 1, comfortable: 1.125}` (a 4px step on a 32px row each way).
- Persistence: `settings-update.ts` normalises `uiDensity` whenever an update contains the key;
  `normalize-loaded-global-settings.ts` keeps an absent value absent and normalises any present one;
  `web-preference-normalization.ts` does the same for web clients (`Object.hasOwn(updates, 'uiDensity')`).
- Apply, `src/renderer/src/hooks/theme/use-ui-density.ts` `useUiDensity(setting)`: normalises, then in an effect
  on `document.documentElement` either deletes `dataset.density` and removes `--density-scale` (normal) or sets
  `data-density="<density>"` and `--density-scale = UI_DENSITY_SCALE[density]`. Called with
  `settings?.uiDensity` from `use-document-appearance.ts` (main window), `popout.tsx` and `space.tsx`.
- CSS, `main.css`: `:root { --density-scale: 1 }`. Under `:root[data-density]`, inside
  `[data-sidebar-content-shell]`, `.settings-view-shell`, `[data-task-page]` and
  `[data-right-sidebar-panel]:not([data-plugin-panel-surface])`, Tailwind's `--spacing` becomes `calc(0.25rem *
  var(--density-scale))`, so padding, gaps and heights scale while `--text-*` sizes do not. Rows placed at fixed
  px reset `--spacing: 0.25rem`: the workspace list's `[data-worktree-sticky-header]` (pinned project and host
  headers, positioned by `virtual-rows.ts`) and any `[data-density-fixed]` element (file search's unmeasured
  result list in `SearchResultsPane.tsx`). Innermost settings rows
  (`.settings-view-shell > :not(aside) [data-settings-row]`) now multiply their `padding-block: 9px` and
  `min-height: 44px` by the scale. `task-page/Frame.tsx` adds the `data-task-page` marker.
- Chat: `native-chat-appearance-style.ts` sets `--chat-estimated-spacing-scale` to `(uiFontSize / 14) *
  UI_DENSITY_SCALE[normalizeUiDensity(settings?.uiDensity)]`; `native-chat-appearance.css` sets the chat root's
  `--spacing: calc(var(--chat-ui-size) / 3.5 * var(--density-scale, 1))`; `native-chat-row-height-estimate.ts`
  multiplies the inter-part gap (`NATIVE_CHAT_ROW_GAP_PX`) by the scale so virtualised heights match;
  `NativeChatRailMessagePanel.tsx` pins its jump-palette rows to `h-[28px]`.
- UI: `UiDensitySetting({density, updateSettings, forceVisible?})` is a `SettingsSegmentedControl` with Compact /
  Normal / Comfortable (`fork.density.*`) writing `{uiDensity: next}`, wrapped in `SearchableSetting` from
  `getUiDensityEntries()` (`appearance-ui-density-search.ts`). It appears in `AppearanceInterfaceSection.tsx`
  (next to UI zoom) and `AppearanceChatSection.tsx` (next to chat text size); both search indexes include it.
- Mobile app and mobile web shell (applied before first render there): area 09.

**Per-commit notes**:

- `194f96e74a4`: adds the optional density setting to global settings, with its normaliser and scale table
  (`uiDensity`, `normalizeUiDensity`, `UI_DENSITY_SCALE`), the
  `useUiDensity` hook that sets `data-density` and `--density-scale` on the root, the scoped `--spacing` rescale
  in `main.css` with fixed-row exemptions, chat spacing and row-height scaling, and the segmented setting in
  Appearance > Interface and Chat.

**Tests**: None added.

**Commits**: `194f96e74a4`.

**Removals / upstream behaviour altered**: Upstream spacing inside those regions now scales when density is not normal.

**Gotchas**: Absent `uiDensity` means normal, so old profiles are unchanged.

## Coverage

36 of 36 commits filed to area 08 in Appendix A are described in a prose clause in their owning section
(checked by script, `check-prose-coverage.py`, against the Appendix A rows for this section). Also documents
the desktop half of `8322182ab96` (filed in area 15; §1a). How blocks were expanded to behaviour level for
sections 7, 8, 11, 12, 15, 16, 18 and 19 (every commit here over about 500 changed lines, except the
cross-section `bff026dadf7`, whose parts are covered by sections 1, 2, 7, 8 and 9).

## Unverified

- `d02a18cf980`: exact styling props on `SidebarSectionHeader.tsx` not read.
- Which mobile files belong only to area 09 vs shared contract was judged from paths, not cross-checked with
  the area 09 writer.
- `runWithFinally` (named in `48d43fd9984`) is used in the renderer (for example
  `GoogleAccountsChoice.tsx`); its defining module was not traced.
- §18: the commit subject names Copy on messages, but no desktop Copy change was found in `4edcfec3fc8`'s
  desktop files; whether Copy already existed upstream or is phone-only was not checked.
- §7, §8, §11, §15, §18 behaviour details were drafted by a reading pass over the code at `main`; constants and
  timeouts were spot-checked (`MAX_NL_COMMAND_LENGTH`, `FINISH_REVIEW_TIMEOUT_MS`, `SUGGESTED_REPLY_TIMEOUT_MS`,
  `MAX_TRACKED_SESSIONS`, `INSTALLED_AGENTS_TTL_MS`, `MAX_CHAT_RECORDS`, `MAX_EARLIER_ROWS`,
  `REWIND_IN_NEW_RECORD_TIMEOUT_MS`), not every clause re-read line by line.
