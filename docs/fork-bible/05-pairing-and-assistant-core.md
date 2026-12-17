# 05. Pairing owner-confirmation and the assistant core (Willy)

This area makes "who is the owner" strict on a desktop host with a window, then builds the assistant on top of that rule. Pairing links asked for outside the window need a native-dialog click (A01); phones added through a paired computer are shown as such (A02); only the window and a phone or computer the owner marked in the window count as the owner (A03); the computer-use helper refuses to drive any Orca window (A04). The assistant is an ordinary Orca bot that the fork marks in its own store (A05), with every RPC classified as ask-first or free (A06), owner-only settings and no delete (A07), a closed home (A08), chats recorded as `yours` (tools) or `outside` (no tools) (A09), sidebar placement (A10), its own preamble rules (A11), a ban on coding actions from unverified calls (A12), routing of connector, event and bot input to outside chats (A13 to A15), a reduced outside preamble (A18), the ask store with hold and approve steps (A19, A20), and a check that a call made with its token acts only as itself (A21). Most guards sit in one place: `guardedRpcCallContext` in `src/main/runtime/rpc/rpc-call-context.ts`, plus the hold step in `RpcDispatcher.invokeUnary`. Later areas (06 asks/safety, 14 owner authority) extend several of these modules; where the code on `main` already shows their additions, this file says so and does not describe them.

Sources for "why": commit bodies, code comments that cite "Decision 33/35/36/40" and "Plan N.N" (the design document those numbers refer to is not in the repo), and PR #4 ("Add the Assistant, approvals, and review workflows"), whose body gives only a summary.

Replay order: A01, A02, A03 (then 7a0753e2281 and its follow-ups), A04, A05, A06, A07, A08, A09, A10, A11, A12, the refactors (a2cdd2f4a04, c5c054e667f, cc26afcd08e, d765fa8127c, 036be21d41f), A13, A14, A15, A18, A19, A20, A21, then the fixes 38a129ff717 and e93f8f4dad1. This needs the fork store (`src/main/fork-store/fork-store.ts`, area 01) and the fork caller / caller tokens (`src/main/fork-bots/fork-caller.ts`, `fork-caller-tokens.ts`, area 03) to exist first.

---

## 1. Pairing link needs a click in the window (A01)

**What**: On a desktop host with a window, `pairing.createOffer` asked for from outside the window (`orca pair`, an add-on, any local program) shows a native confirmation dialog in Orca. The link is made only on "Make the link". Declining returns `reason: 'pairing_declined_in_window'`; no visible window returns `reason: 'pairing_needs_window_click'`. `orca serve` and orcad are unchanged.

**Why**: Commit body and the file comment: "Whoever holds the link can use this Orca as its owner." A native dialog is used "so nothing running in the window's page can answer it" (Decision 40).

**How**:

- `src/main/fork-pairing/pairing-offer-approval.ts`: type `PairingOfferApproval` (returns null to allow, or an `{ available: false, reason, guidance }` result) and `withPairingOfferApproval(offers, approval, signal)`, which wraps upstream's `PairingOffersRpcContext.create`.
- `src/main/fork-pairing/pairing-offer-window-approval.ts`: `windowPairingOfferApproval(getWindow)` builds the dialog through upstream's `confirmPluginAction` (`src/main/plugins/consent/plugin-action-confirmation.ts`). Message differs for `scope === 'mobile'`; an extra line is added when `params.grantDesktopControl`. Strings are `fork.pairing.windowApproval.*` in `src/renderer/src/i18n/fork-en.json`, read with `translateMain`.
- Hook into upstream `src/main/runtime/rpc/server/runtime-rpc-request-admission.ts`: new field `pairingOfferApproval` and method `setPairingOfferApproval()`; where the class builds `pairingOffers` from `this.ownerPairingOffers()`, it is wrapped in `withPairingOfferApproval(...)`.
- Hook into upstream `src/main/startup/runtime-startup/main-process-runtime-launch.ts`: after `state.core.runtimeRpc = runtimeRpc`, inside `if (!serveOptions && !isOrcadSidecarLaunch())`, call `runtimeRpc.setPairingOfferApproval(windowPairingOfferApproval(() => state.mainWindow))`.
- `src/cli/specs/pair.ts`: one-line help text change.

**Tests**: `src/main/fork-pairing/pairing-offer-window-approval.test.ts`.

**Commits**: `90be85cd0da`.

Per-commit notes:

- `90be85cd0da`: adds `pairing-offer-approval.ts` and `pairing-offer-window-approval.ts`, hooks `setPairingOfferApproval` into `runtime-rpc-request-admission.ts`, and installs the native dialog only on window hosts at startup.

**Removals / upstream behaviour altered**: Upstream made pairing offers from any local caller without a prompt. Now that needs a click on window hosts.

**Gotchas**: The gate is in the runtime, which also runs headless; only the startup branch installs the dialog. Keep the `!serveOptions && !isOrcadSidecarLaunch()` guard or headless servers will refuse every offer.

---

## 2. A phone a paired computer added is listed as its own named row (A02)

**What**: Settings > Mobile and the Mobile page show "added by <computer>" or "paired with a link from <computer>'s terminal" for phones that came through a paired computer, instead of listing them like phones paired here.

**Why**: Commit body. The shared type comment adds that such a computer "held its credential, so it never counts as yours (decision 40)".

**How**:

- `src/shared/fork-pairing/phone-paired-through.ts`: type `PhonePairedThrough = { kind: 'added-by-computer' | 'link-from-computer-terminal'; computer: string }`.
- `src/main/fork-pairing/phone-paired-through.ts`: `phonePairedThrough(phone, devices)` uses upstream `DeviceEntry.parentDeviceId` (added-by-computer) or `createdByDeviceId` (link from its terminal) and looks up the computer's name.
- `src/main/ipc/mobile.ts`: the paired-device list adds `pairedThrough: phonePairedThrough(d, all)`.
- Renderer: `src/renderer/src/components/fork-pairing/PhonePairedThroughNote.tsx`, used from `components/mobile/MobileHeroPairedDevices.tsx` and `components/settings/mobile/pairing/MobilePairedDevicesSection.tsx`; type field in `components/mobile/paired-mobile-devices.ts`; preload type in `src/preload/api/mobile/mobile-bridge.ts`; i18n keys in `fork-en.json`.

**Tests**: None specific.

**Commits**: `2849387d412`.

Per-commit notes:

- `2849387d412`: adds `phonePairedThrough` in main and shared, a `pairedThrough` field on the mobile device list, and `PhonePairedThroughNote.tsx` shown in both Mobile device lists.

**Removals / upstream behaviour altered**: Device rows gain a note; nothing removed.

**Gotchas**: `MobilePairedDevicesSection.tsx` is touched again by A03; apply A02 first.

---

## 3. Only the window and a device marked as yours count as the owner (A03)

**What**: On a desktop host with a window, every owner-only check passes only for the window (`caller.kind === 'desktop'`) and for a phone or paired computer the owner marked as theirs in Settings > Mobile or Settings > Remote Orca Servers, confirmed in a native dialog. A paired device's agent CLI (`caller.agent === true`), a phone a paired computer added, links made in that computer's terminals, and browser session-only keys never count. `orca serve` and orcad keep upstream's rule ("anything that does not say it is an agent").

**Why**: Commit bodies 93260e67918 and 7a0753e2281. The second: "Owner-only checks failed for every paired desktop, so a desktop you use to reach this Orca lost its owner powers." The computer dialog text explains the risk: its link is in a file on that computer, so any program there could use it.

**How**:

- `src/main/fork-pairing/owner-rule.ts` (imports nothing of the runtime): module state `markedDevice`; `applyWindowOwnerRule(isMarkedDevice | null)`, `windowOwnerRuleOn()`, `isYourDevice(deviceId)`, `deviceTypedAsOwner(typedBy: AgentJournalTypedBy)`.
- `src/main/fork-pairing/owner-caller.ts`: `isOwnerRpcCaller(caller)` and `pairedDeviceCountsAsOwner(caller)`. This is the single owner predicate the fork uses everywhere.
- `src/main/fork-pairing/your-device-marks.ts` (renamed from `your-phone-marks.ts`): fork-store kind `'pairing.yourDevice'`, key = deviceId, value `{ markedAt }`; `isMarkedDevice`, `markYourDevice`.
- `src/main/fork-pairing/your-device-ipc.ts` (replaces deleted `your-phone-ipc.ts`): `deviceMayBeYours(device)` (mobile: upstream `isPairedMobileDevice`; runtime scope: `lastSeenAt > 0` and not `ephemeral`; both: no `parentDeviceId`, no `createdByDeviceId`) and `registerYourDeviceHandler(ipc, devices)` for IPC `mobile:setDeviceYours` `{ deviceId, yours }` returning `YourDeviceMarkResult` (`src/shared/fork-pairing/your-device.ts`, renamed from `your-phone.ts`). It refuses unless `event.senderFrame === event.sender.mainFrame`, and marking (not unmarking) needs `confirmPluginAction` to return `'allowed'`.
- Startup: in `main-process-runtime-launch.ts`, same branch as A01, `applyWindowOwnerRule(isMarkedDevice)`.
- Upstream call sites switched to `isOwnerRpcCaller` / `pairedDeviceCountsAsOwner`: `src/main/fork-bots/fork-caller.ts`, `runtime/rpc/methods/bots-caller-gates.ts` (upstream `ownerOnly`), `bot-groups.ts`, `bots-google-setup.ts`, `bots-google-setup-saved-key.ts`, `bots-tools-host-mcp.ts`, `google.ts`, `orchestration/access/worker-approval-access.ts`. In `bots-caller-gates.ts` upstream `ownerOnly` now calls `isOwnerRpcCaller`, and a new `personOnly(context, refusal)` keeps the old "not an agent" rule; `browser/browser-screencast.ts` switches its three page-handoff/download checks from `ownerOnly` to `personOnly` so a paired window still does these for itself. `src/main/bots/bot-typed-in-orca.ts` uses `deviceTypedAsOwner` for "whose turn a typed message is".
- IPC/UI: `src/main/ipc/mobile.ts` adds `mayBeYours`, `yours` to device rows and registers the handler (`register-lazy-mobile-handlers.ts`); preload `setDeviceYours` in `src/preload/api/mobile/mobile-api.ts` and `mobile-bridge.ts`; web stub in `renderer/src/web/preload-api/host-capabilities/web-mobile-api.ts`; switch component `renderer/src/components/fork-pairing/YourDeviceSwitch.tsx` (replaces deleted `YourPhoneSwitch.tsx`) used in `MobilePairedDevicesSection.tsx` and `settings/runtime-environments/pairing/RuntimeAccessGrantList.tsx`; `RuntimePairingUrlGenerator.tsx` and `shared/remote-runtime/host-catalog/runtime-access-grants.ts` carry the grant fields the list needs.

**Tests**: `src/main/fork-pairing/owner-caller.test.ts` (a76106ab014 changed it to pass marked devices to `applyWindowOwnerRule` instead of mocking the store).

**Commits**: `93260e67918` (phones), `7a0753e2281` (paired computers; renames phone files to device files), `13be16a91e0` (comment in the startup file), `a76106ab014` (test).

Per-commit notes:

- `13be16a91e0`: comment-only change in `main-process-runtime-launch.ts`, rewording the Decision 40 note from "a phone marked as yours" to "a phone or computer marked as yours".

**Removals / upstream behaviour altered**: Upstream's owner check (`!isAgentRpcCaller`) is replaced on window hosts. Every paired desktop and unmarked phone loses owner powers there until marked.

**Gotchas**: Upstream edits `bots-caller-gates.ts`, `google.ts` and `worker-approval-access.ts` often; re-check every new `ownerOnly`-style check upstream adds and route it through `isOwnerRpcCaller`. `owner-rule.ts` must stay free of runtime imports (journal readers import it).

---

## 4. The computer-use helper refuses Orca's own window (A04)

**What**: Every `computer.*` call that targets an app first resolves it and refuses this Orca's process and any app named `orca`/`orca-ide` or with bundle id `com.stablyai.orca` (or a `.app/Contents` path of it), with `RuntimeClientError('app_blocked', ...)`.

**Why**: File comment: otherwise "anything allowed to use it could click Orca's own buttons as the owner: answer a pairing prompt, approve an ask, change a bot" (Decision 40 / plan 10).

**How**: `src/main/fork-computer/orca-window-guard.ts`: `isOrcaApp`, `orcaWindowRefusal`, `refuseOrcaTarget(params, resolve)`, `guardOrcaWindow({ launchApp, listWindows, snapshot, action })`. In upstream `src/main/runtime/rpc/methods/computer/computer.ts` the sidecar calls are wrapped once: `const sidecar = guardOrcaWindow({...})`, and the method handlers call `sidecar.*`. `launchApp` is checked by name before launch and by result after; `snapshot`/`action` resolve the target via `listWindows` first.

**Tests**: None specific.

**Commits**: `a592d9bf56b`.

Per-commit notes:

- `a592d9bf56b`: adds `orca-window-guard.ts`, wraps the sidecar calls in `computer.ts` with `guardOrcaWindow`, and raises the `computer.ts` count in `config/main-blocking-helper-baseline.txt`.

**Removals / upstream behaviour altered**: The helper can no longer target Orca.

**Gotchas**: `config/main-blocking-helper-baseline.txt` ratchet: the `computer.ts` count went to 7. Upstream changes to `computer.ts` conflict with the wrapper.

---

## 5. The assistant: fork-store mark and one-time creation (A05)

**What**: Where Orca has its window, on startup and whenever bots turn on (setting `botsEnabled` or the team policy flag), Orca makes the assistant bot if the fork store marks none or the marked bot is gone. It is created on the host's ready default agent, with the first-run turn ended, Look around off, no connectors, no schedules and "Who can ask" empty. Name on `main`: `ASSISTANT_NAME = 'Willy'` (created as "Assistant" in these commits; renamed later in `bff026dadf7`, another area).

**Why**: Decision 33 (file comments): the mark lives in the fork store "so an upstream build opening this profile sees an ordinary bot". Look around off (ed04cdc8c1b): "the assistant does not use Look around (Claude Code and Codex only); its unasked work is schedules, which every provider runs."

**How**:

- `src/main/fork-assistant/assistant-mark.ts`: fork-store kind `'assistant'`, key `'bot'`, value `{ botId, createdAt }`; `assistantBotId(store?)`, `isAssistantBot(botId, store?)`, `markAssistant(store, botId)`. Every other assistant module asks these.
- `src/main/fork-assistant/assistant-create.ts`: `ensureAssistant(host, store)` (single in-flight promise so two calls never make two), `AssistantHost` (`bots.enabled/create/update/endFirstRun/list`, `newBotAgent`). After create: `endFirstRun`, `update(lookAround: { ...LOOK_AROUND_DEFAULTS, on: false })`, `markAssistant`, `notifyForkBotsChanged()`. (`withDefaultPicture` is a later addition.)
- `src/main/fork-assistant/assistant-startup.ts`: `startAssistant(runtime, store)` with `newBotAgent` from `hostBotAgentChoices(runtime).defaultAgent`; subscribes to `store.onSettingsChanged` (`botsEnabled === true`) and `onTeamFeatureBlockChanged(ORCA_CLOUD_TEAM_POLICY_FLAGS.bots, ...)`. Errors are logged, never thrown. (`aiVaultSearch`, `readCodexConfigServers`, `setOutsideTurnsRuntime` are later items.)
- Hook: `main-process-runtime-launch.ts`, `if (state.core.runtime && state.store && !isOrcadSidecarLaunch())` then `startAssistant(...)` in a try/catch.

**Tests**: covered indirectly by `assistant-settings-guard.test.ts` (ed04cdc8c1b added the Look-around case).

**Commits**: `89365c99298`, `ed04cdc8c1b` (Look around off).

Per-commit notes:

- `89365c99298`: adds `assistant-mark.ts`, `assistant-create.ts` and `assistant-startup.ts`, and calls `startAssistant` from `main-process-runtime-launch.ts` on non-orcad hosts to create the bot once.

**Removals / upstream behaviour altered**: None; a new bot appears.

**Gotchas**: Must run after the fork store is opened for the active profile. Headless hosts never create it.

---

## 6. Every Orca command classified as ask-first or free (A06)

**What**: A table of every RPC method: ask-first (with a kind) or free. Changes no behaviour by itself; later guards (A07, A12, A19) read it. A test fails on any registered command that is neither, so each new upstream command is looked at once.

**Why**: Plan 5.1 / 5.4 (file comments).

**How**:

- `src/main/fork-assistant/ask-first-commands.ts`: `AskFirstKind` = `'send-outside' | 'shared-work' | 'delete' | 'change-bot' | 'bot-reach' | 'schedule' | 'project'`; `AskFirstCommand = { kind, when? }`; `ASK_FIRST_COMMANDS` (method to kind, `when` narrows e.g. "when the bot named is not the caller's own"); `ASK_FIRST_NAMESPACES` (`accounts: bot-reach`).
- `src/main/fork-assistant/command-classification.ts`: `FREE_NAMESPACES`, `READ_COMMAND_NAME` (regex on the last name segment: `get|list|read|show|...`), `FREE_COMMANDS` (space-separated per namespace), `classifyCommand(method)` returning the ask-first entry, `{ kind: 'free' }` or `{ kind: 'unclassified' }`.

**Tests**: `src/main/fork-assistant/command-classification.test.ts` (fails on unclassified methods).

**Commits**: `548a4fca0fa`.

Per-commit notes:

- `548a4fca0fa`: adds `ask-first-commands.ts` and `command-classification.ts` with `classifyCommand`, plus a test that fails on any unclassified RPC method; no command's behaviour changes.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Every upstream sync that adds RPC methods breaks this test until the new methods are classified. That is intended.

---

## 7. The assistant can't be deleted; only the owner changes its settings (A07)

**What**: `bots.delete` naming the assistant is refused for everyone (`assistant_not_deletable`). Any `change-bot`, `bot-reach`, `schedule` or `delete` command naming it (by `botId`, `bot.botId`, `updates.bot.botId`, a `callerSessionId` of its chat, or an `automation.*` id whose schedule runs it) is refused unless the caller is the owner (`assistant_owner_only`, which names marked computers since 237c098bf8f). The assistant itself may still change its own memory and its own schedules (`ITS_OWN_THINGS`). The window hides Delete for it and shows a note that connecting apps lets other people's messages reach it.

**Why**: Decision 33, plan 3.1, decision 36 (file comment).

**How**:

- `src/main/fork-assistant/assistant-settings-guard.ts`: `assertAssistantSettingsCaller(method, params, context, assistant = assistantBotId)`, constants `ASSISTANT_NOT_DELETABLE`, `ASSISTANT_OWNER_ONLY`, `GUARDED_KINDS`, `ITS_OWN_THINGS`. Called from `guardedRpcCallContext` (see section 12). On `main` it also short-circuits on `assistantOwnerUsesSharedRoute` / `assistantOwnerNeedsApproval` (area 14) and lets the assistant's own `bot-reach` calls through to the hold step.
- `src/main/fork-bots/fork-bots-settings.ts` and `src/shared/fork-bots/fork-bots-settings-types.ts`: settings snapshot gains `assistantBotId: string | null`.
- Renderer: `components/fork-assistant/use-is-assistant.ts`, `BotSettingsDeleteButton.tsx` (extracted from upstream `bots/settings-view/BotSettingsRoot.tsx`, hidden for the assistant), `AssistantReachNote.tsx`; `bots/BotRowContextMenu.tsx` drops Delete for it; i18n in `fork-en.json`.
- Initially automation create/update/delete were added to `FORK_GATED_RPC_METHODS` in `src/shared/fork-bots/fork-gated-methods.ts` so they carried the chat token; superseded by a2cdd2f4a04 (section 12).

**Tests**: `src/main/fork-assistant/assistant-settings-guard.test.ts` (09fb9d85647 passes the assistant id instead of mocking the store).

**Commits**: `9e746c4984e`, `237c098bf8f` (refusal text), `09fb9d85647` (test).

Per-commit notes:

- `9e746c4984e`: adds `assistant-settings-guard.ts` called from `rpc-call-context.ts`, `assistantBotId` in the settings snapshot, and the renderer `BotSettingsDeleteButton.tsx`, `AssistantReachNote.tsx` and `use-is-assistant.ts`.

**Removals / upstream behaviour altered**: The Delete button moved out of `BotSettingsRoot.tsx` into `BotSettingsDeleteButton.tsx`.

**Gotchas**: `BotSettingsRoot.tsx` and `BotRowContextMenu.tsx` are upstream hot spots.

---

## 8. The assistant's home is closed; no bot reads it (A08)

**What**: The assistant's memory and chats are read only by the owner and the assistant, whatever its memory-sharing setting. A chat launched in its home folder starts only if Orca recorded it as the assistant's (a caller-token grant for its bot) or it is Orca's own background run (Tidy-up, Look around); otherwise `assistant_home_closed`. Reads of its data by other callers are refused at the call checkpoint from one table; chat attachments and transcript handoffs aimed at it are window-only; a chat read made before the chat host is up is refused with "try again" and starts the host.

**Why**: Decision 35 and plan 8 (file comments): a chat in its home "is given its memory (the preamble is chosen by folder), so one started by anything else, such as `orca agent launch` into the folder, could read it."

**How**:

- `src/main/fork-assistant/assistant-home-launch.ts`: `assertAssistantHomeLaunch(bot, grant, orcaRun, isAssistant?)`, `ASSISTANT_HOME_CLOSED`. Called from upstream `src/main/bots/bot-structured-session-wiring.ts` on every launch and relaunch.
- `src/main/fork-bots/fork-memory-sharing.ts`: in the sharing decision, `caller.kind !== 'owner' && isAssistantBot(botId)` refuses (one-way exception; the assistant reading others is a later item).
- `src/main/bots/bot-session-mentions.ts`: a named chat of the assistant in a mention is not expanded.
- `src/main/fork-assistant/assistant-read-guard.ts` (c5c054e667f, extended by 036be21d41f): `assertMayReadAssistant(request, context, assistant?, chatsPlaced?)`, `selectorValue`, `namesHome`. It reads `BOT_DATA_READS` (method to `{ kind, field, pathFields?, terminalField? }`, kinds `bot | chat | session-address | task | dispatch | server-path | workspace | terminal | app-only | in-handler`), `NO_BOT_DATA_READS` and `READ_REVIEWED_NAMESPACES`. On `main` these tables live in `assistant-read-catalog.ts` (moved there by `38676a950de`, another area); in c5c054e667f they were in the guard file. Refusal text uses `FORK_MEMORY_NOT_SHARED`.
- 036be21d41f: terminal read/show resolve the terminal's workspace via a new `terminalWorktreeId` on the runtime (`src/main/runtime/terminal/query/pty-terminal-summary.ts`), so `terminal-query-methods.ts` went back to upstream; `forkSessionBotsInstalled()` added in `src/main/fork-bots/fork-session-bot.ts`.
- The first version (81f3e7020bb) patched individual handlers (`ai-vault.ts`, `worker-control.ts`, `terminal-query-methods.ts`, `structured-agent-session-create-handler.ts`, `fork-session-grants.ts`, `fork-bots-read-access.ts`). c5c054e667f and 036be21d41f removed most of those patches in favour of the checkpoint table.

**Tests**: `src/main/fork-assistant/assistant-reads.test.ts` (233d7ed4a60 passes the assistant in), `src/main/fork-assistant/assistant-read-guard.test.ts` (fails when a command in `READ_REVIEWED_NAMESPACES` is in neither table).

**Commits**: `81f3e7020bb`, `c5c054e667f` (central table; supersedes per-command patches), `233d7ed4a60` (test), `036be21d41f` (terminal, worker dock, attachments, chat-host-not-up).

**Removals / upstream behaviour altered**: Reads of the assistant's memory/chats by any non-owner bot or agent now fail regardless of sharing settings.

**Gotchas**: The catalog test fails on new upstream read commands in the reviewed namespaces. `bot-structured-session-wiring.ts` is touched by many fork items; apply in order.

---

## 9. Each assistant chat is `yours` or `outside` from the start (A09)

**What**: Every chat of the assistant gets a kind once, at creation. `yours` when Orca makes it for the owner (its Home chat, a side chat the owner opens, a schedule's run at its time, continuing or filing a chat of yours); `outside` otherwise. An outside chat, or one with no recorded kind, launches tool-free on every provider through the reply-only path, and any `orca` call from it is refused (`assistant_outside_chat`). The Home chat is always treated as `yours`, even if made before kinds existed. The owner's new chat never reuses an empty outside one.

**Why**: Plan 6.1 (file comment). Fixes 4c1ed266b5e and 87aab1dfc9f: plan 3.2 / 6.1, "its Home chat is the owner's"; the second fix made the orca-call check use the same rule as launch.

**How**:

- `src/main/fork-assistant/assistant-chat-kind.ts`: `AssistantChatKind`, fork-store kind `CHAT_KIND = 'assistant.chatKind'` (key sessionId), `recordAssistantChatKind` (write-once, assistant only), `recordedAssistantChatKind` (falls back to the chat a `/clear` continues via `createChatOrcaSessionIdResolver`), `isAssistantOutsideChat(sessionId, botOfChat, isHomeChat)`, `assertNotFromOutsideChat`, `outsideChatCandidates` (token's session, `orchestrationCompatibilityEvidence.agentSessionId`, `params.callerSessionId`; empty for the owner), `OUTSIDE_CHAT_REFUSAL`. (`onToolFreeAgent` is a later item, A35.)
- d765fa8127c: upstream `startBotSession` in `src/main/bots/bot-chat-session.ts` takes `yours?: true` and calls `recordAssistantChatKind(sessionId, bot.id, input.yours ? 'yours' : 'outside')`. Callers that pass `yours`: the Home chat and owner side chat in `runtime/rpc/methods/bots.ts`, time-schedule runs in `bot-automation-sessions.ts`, `fork-bots/fork-continue-with-model.ts`, `fork-bots/fork-file-chat.ts`. This replaced 62e6fb5ef06's "record yours first, let the grant in `fork-session-grants.ts` record outside".
- cc26afcd08e: moved `botWorkspaceSelector` and `botOnAgent` into new `src/main/bots/bot-chat-agent.ts` to keep `bot-chat-session.ts` under the file line cap. No behaviour change.
- Launch: `bot-structured-session-wiring.ts` checks `isAssistantOutsideChat(record.sessionId, undefined, isHomeChat)` and launches tool-free.
- Checkpoint: `guardedRpcCallContext` calls `assertNotFromOutsideChat(outsideChatCandidates(request, context), id => runtime.bots.list().some(bot => bot.chatSessionId === id))`.

**Tests**: `src/main/fork-assistant/assistant-chat-kind.test.ts`.

**Commits**: `62e6fb5ef06`, `4c1ed266b5e` (Home chat at launch), `87aab1dfc9f` (Home chat at the call check), `cc26afcd08e` (refactor), `d765fa8127c` (kind passed at creation; supersedes the grant-recorded path).

**Removals / upstream behaviour altered**: `startBotSession` gains a parameter; non-assistant bots are unaffected.

**Gotchas**: A chat with no kind is outside. Any new code path that makes an owner chat of the assistant must pass `yours: true`, or the owner loses tools in it.

---

## 10. Sidebar: first in the Bots list; its ongoing chat first under it (A10)

**What** (on `main` now): The assistant's row leads the Bots list in every sort, and its open Home (ongoing) chat is listed first under it in the sidebar and Chats panel. Clicking the assistant's row starts a new blank chat, like every other bot.

**History**: As first shipped in `44997869256`, A10 also changed the click: the assistant was first in the list and clicking its row opened its ongoing Home chat instead of a new chat (`start-bot-row-chat.ts` chose `openBotChat(bot)` when `currentForkBotsSettings()?.assistantBotId === bot.id`). `def910903f2` reversed that: `startBotRowChat` now always starts a fresh chat for every bot entry including the assistant, and the same rule was applied to the collapsed preview, the command palette, the group header's member menu and the phone's Needs me row (which opens a new blank chat). See area 02 §11a for the desktop details and area 09 for the phone. Only the ordering half of A10 (`withAssistantFirst`, `withOngoingChatFirst`) remains.

**Why**: Ordering: plan 3.2 (file comment in `assistant-sidebar-order.ts`). The reversal: the owner's rule that every bot row opens a blank chat (comment in `start-bot-row-chat.ts`, commit message of `def910903f2`).

**How**: `src/renderer/src/components/fork-assistant/assistant-sidebar-order.ts`: `withAssistantFirst(entries, assistantId)`, `withOngoingChatFirst(chats, isAssistant)` (chat with `origin === 'home'` and not closed). Applied in upstream `components/bots/use-bot-sidebar-arrangement.ts`, `use-bot-chat-tree.ts`, `BotSidebarChats.tsx`; `use-fork-bots-settings.ts` exposes `assistantBotId`. `44997869256` also edited `components/fork-bots/start-bot-row-chat.ts` to open the Home chat for the assistant; that edit is removed by `def910903f2`, so a replayer can skip it. e93f8f4dad1 makes `use-fork-bots-settings.ts` reach `window.api?.forkBots` optionally so the sidebar renders without the desktop bridge.

**Tests**: The upstream `SidebarBotsEmptyState` test broke before e93f8f4dad1.

**Commits**: `44997869256`, `e93f8f4dad1` (optional bridge access). Click behaviour superseded by `def910903f2` (area 02 §11a).

**Removals / upstream behaviour altered**: Sort order changes for one row and its ongoing chat. No click behaviour differs from other bots on `main`.

**Gotchas**: The sidebar hooks are upstream hot spots.

---

## 11. The assistant's own rules in its preamble (A11)

**What**: A preamble section Orca writes (so `SOUL.md` cannot drop it): it is the owner's personal assistant, hands code work to the project's bot rather than coding, keeps what it learns in memory and skills, keeps its memory to itself, and in tool-free chats only replies.

**Why**: Commit body.

**How**: `src/main/fork-assistant/assistant-rules.ts`: `assistantRulesSection(botId, orcaCli)` returns null for non-assistant bots. Upstream `src/main/bots/bot-preamble.ts` calls it and, for the assistant, inserts the section before `## Tools` in `buildBotPreamble` (and, on `main`, appends it after Rules in `botRulesBlock`). Upstream's `## Rules` section, including the generic start-a-worker rule, is left intact; the assistant's section tells it to hand code work to the project's bot instead (the commit message's "instead of the generic start-a-worker rule" describes the guidance, not a code removal). The text on `main` was rewritten by later items (Foreman handoff, worker-start in its home, USER.md via `assistantUserSection`).

**Tests**: None specific in this commit.

**Commits**: `d8afdcb54b2`.

Per-commit notes:

- `d8afdcb54b2`: adds `assistantRulesSection` in `assistant-rules.ts` and makes `bot-preamble.ts` insert that section for the assistant before its `## Tools` section.

**Removals / upstream behaviour altered**: None removed. For the assistant only, an extra "You are the assistant" section is added to the preamble; upstream's Rules, including the generic worker rule, stay.

**Gotchas**: `bot-preamble.ts` is shared with many fork items.

---

## 12. Not a coding agent; the caller token on every call (A12 and the token refactor)

**What**: From the assistant's chat or an agent it started (by token, the CLI session, or `callerSessionId`), Orca refuses making workspaces or projects, launching agents or chats, starting workers or runs, creating or typing into terminals, typing into another agent's chat, and schedules that run an agent in a workspace (`assistant_not_coding`). The CLI now sends a bot chat's caller token on every local call in the request envelope.

**Why**: Commit bodies. a2cdd2f4a04: the token went only on a hand-kept list of commands inside their params, and "A07 and A12 kept adding to that list".

**How**:

- `src/main/fork-assistant/assistant-not-coding.ts`: `REFUSED` set, `CODING_SCHEDULE_FIELDS` (`agentId`, `repo`, `workspace`, `workspaceMode`, `runContext`), `fromAssistant(request, context, assistantId)`, `checksAssistantCodingRole`, `assertAssistantNotCoding`, `ASSISTANT_NOT_CODING`. On `main` it is relaxed by area 14 for verified owner turns (`assistantOwnerTurn`, `assistantOwnerNeedsApproval`) and worker starts in its home (`startsWorkerElsewhere`).
- Token in envelope (a2cdd2f4a04): `src/cli/runtime/fork-caller-token-params.ts` `withForkCallerToken(envelope)` reads `readInjectedForkCallerToken()`; `src/cli/runtime/client.ts` applies it to local calls only (never a paired host); `transport.ts` passes it; `src/shared/remote-runtime/rpc/runtime-rpc-envelope.ts` and `src/main/runtime/rpc/core.ts` add `forkCallerToken`; `fork-caller.ts` `resolveForkCaller(method, params, caller, envelopeToken)` reads the envelope first and still accepts `FORK_CALLER_TOKEN_PARAM` in params from an older CLI. The per-command list was removed from `fork-gated-methods.ts`.
- The checkpoint, final shape in `src/main/runtime/rpc/rpc-call-context.ts` `guardedRpcCallContext`: `setForkCaller(...)`, then (later items) `assertAssistantOwnSettingsCaller`, `assertAssistantActsAsItself` (A21), `assertAssistantSettingsCaller` (A07), `assertNotFromOutsideChat` (A09), then `finishAssistantGuards`: `assertAssistantNotCoding` (A12), `assertMayReadAssistant` (A08), `assertMayTypeIntoAssistantChat` (A15). The owner-turn proof branch between them belongs to area 14.

**Tests**: `src/main/fork-assistant/assistant-not-coding.test.ts` (on `main`; added outside this list).

**Commits**: `7a1f7637cca`, `a2cdd2f4a04`.

Per-commit notes:

- `7a1f7637cca`: adds `assistant-not-coding.ts` (`assertAssistantNotCoding`) called from `rpc-call-context.ts`, and lists the refused commands in `fork-gated-methods.ts` so they carried the chat token.

**Removals / upstream behaviour altered**: The hand-kept token-param list in `fork-gated-methods.ts` is gone. The CLI envelope grows a field.

**Gotchas**: `client.ts` and `runtime-rpc-envelope.ts` are upstream-owned. Never send the token to a paired host.

---

## 13. Connector conversations go to an outside chat (A13)

**What**: A Slack, GitHub or Linear message that would land in an assistant chat with tools (its Home chat or a `yours` chat a thread links to) opens a new outside chat; the thread link follows it.

**Why**: Plan 6.1 and 17 (file comment).

**How**: `src/main/fork-assistant/assistant-outside-routing.ts`: `isAssistantChatWithTools(sessionId, ...)`, `connectorChatForAssistant(chat, bots, ...)` which calls `bots.open({ kind: 'bot', botId })` without `yours` (so recorded outside). Hook: upstream `src/main/external-conversations/external-conversation-seam.ts`, `chat = await connectorChatForAssistant(chat, host.bots)` before delivery.

**Tests**: `src/main/fork-assistant/assistant-outside-routing.test.ts`.

**Commits**: `79fb433f776`.

Per-commit notes:

- `79fb433f776`: adds `assistant-outside-routing.ts` with `connectorChatForAssistant` and calls it from `external-conversation-seam.ts` before a connector message is delivered to a chat.

**Removals / upstream behaviour altered**: For the assistant only, the chosen chat is replaced.

**Gotchas**: None recorded.

---

## 14. Someone else's event runs in a new outside chat (A14)

**What**: A schedule run of the assistant carrying an event that is not the owner's (including a replay) starts a new outside chat and takes no thread, whatever chat the schedule names. Only mail the owner sent only to themselves (Gmail `SENT` label, Gmail-verified sender equal to the account, no other recipients) and calendar events they organize count as theirs; Slack, GitHub, Linear and webhooks never do.

**Why**: Plan 6.2 / 17 (file comment): cloud claims about the actor cannot be checked locally; DMARC proves only the domain.

**How**: `src/main/fork-assistant/assistant-event-owner.ts`: `mailIsOwnersOwn(account, mail)`, `eventIsOwners(event)`, `runsAsOutsideChat(botId, run, assistant?)`. Hooks: upstream `src/main/google/google-trigger-match.ts` adds `fromOwner: true` to the event when `mailIsOwnersOwn`; upstream `src/main/automations/bot-automation-launch.ts` sets `runsIn = 'new'`, no chosen chat, results to chat when `runsAsOutsideChat`.

**Tests**: `src/main/fork-assistant/assistant-event-owner.test.ts`.

**Commits**: `42d6e9a8c92`.

Per-commit notes:

- `42d6e9a8c92`: adds `assistant-event-owner.ts`, marks owner-sent mail `fromOwner` in `google-trigger-match.ts`, and makes `bot-automation-launch.ts` run non-owner events in a new chat.

**Removals / upstream behaviour altered**: For the assistant, a schedule's chosen chat is ignored for non-owner events.

**Gotchas**: `bot-automation-launch.ts` is an upstream hot spot.

---

## 15. Only the owner types into its `yours` chats; bots' requests get an outside chat (A15)

**What**: Sending, editing a queued message, rewinding and the other chat-steering commands into an assistant chat with tools are refused unless the caller is the owner (`assistant_chat_yours`). A request from another bot or agent, by alias or to a `yours` chat, opens a new outside chat.

**Why**: Plan 6.1 and 17 (file comment). Group rooms need nothing: their member chats are already outside (commit body).

**How**: `src/main/fork-assistant/assistant-chat-inbox.ts`: `TYPES_INTO_CHAT`, `namedSessions(params)` (handles `sessionId`, `envelope.sessionId`, `sessionIds`, or `'every'`), `assertMayTypeIntoAssistantChat`, `assistantRequestNeedsOutsideChat`, `withAssistantOutsideChat(receiving)` (adds `newChat: true`), `YOURS_CHAT_REFUSAL`. Hooks: `guardedRpcCallContext` (above); upstream `src/main/runtime/rpc/methods/orchestration/messaging/bot-recipient.ts` wraps both recipient paths with `withAssistantOutsideChat`. On `main` "with tools" is `isAssistantSessionWithTools` from `assistant-provider-tools.ts` (later item).

**Tests**: `src/main/fork-assistant/assistant-chat-inbox.test.ts`.

**Commits**: `ad40777e26a`.

Per-commit notes:

- `ad40777e26a`: adds `assistant-chat-inbox.ts`, calls `assertMayTypeIntoAssistantChat` from `rpc-call-context.ts`, and wraps both recipient paths of `bot-recipient.ts` with `withAssistantOutsideChat`.

**Removals / upstream behaviour altered**: Non-owner sends into the assistant's own chats now fail.

**Gotchas**: Upstream adding new `agentSession.*` steering commands must be added to `TYPES_INTO_CHAT`.

---

## 16. Outside chat preamble: no memory, today's calendar, rules (A18)

**What**: An outside chat launches with its own preamble: what the chat is (someone else's words, no tools, nothing sent by itself), the owner's calendar for today, `SOUL.md`, and its name. Its turn context is never started, so no `MEMORY.md`, memory updates or notes of other chats.

**Why**: Plan 6.3 / 17 (file comment): so a draft "is not written blind" yet holds no memory.

**How**: `src/main/fork-assistant/assistant-outside-preamble.ts`: `OUTSIDE_CHAT_RULES`, `assistantOutsidePreamble(bot, launchDirectory, fs, sessionId?, calendar?)`. `src/main/fork-assistant/assistant-owner-calendar.ts`: `ownerCalendarToday(read?)` via `googleApi(undefined)` + `listCalendarEvents` (split out in 38a129ff717). Hook: `bot-structured-session-wiring.ts`, when `isAssistantOutsideChat(...)`, use this preamble and skip the turn context. (Review runs, `OUTSIDE_FORM_RULES` and `watchAssistantOutsideTurns` are later items.)

**Tests**: None specific in this commit.

**Commits**: `0a97895c6eb`.

Per-commit notes:

- `0a97895c6eb`: adds `assistant-outside-preamble.ts` and changes `bot-structured-session-wiring.ts` so an outside chat uses that preamble and never starts its turn context.

**Removals / upstream behaviour altered**: For outside chats, upstream's bot preamble and turn context are not used.

**Gotchas**: The calendar read fails quietly to a fixed line.

---

## 17. The ask store, the hold step and the asks list (A19)

**What**: When the assistant calls a command switched on for asking, the dispatcher does not run it. Orca stores a copy of the call (without caller identity fields) as an ask, writes a status line in the asking chat, notifies the owner (banner and phone push), and returns `{ heldForOwner: { askId, message } }`, whose message tells the model not to retry. Same method+params while waiting is one ask; a declined ask is not re-asked for a day; unanswered asks go stale after a week. The assistant's panel lists waiting asks; the window's main frame can decline one. This item adds the mechanism; kinds are switched on by later items (area 06).

**Why**: Plan 5.2 / 17.1 (file comments): return a plain result "so the model does not look for another way".

**How**:

- `src/shared/fork-assistant/assistant-asks.ts`: `AssistantAsk` (`id, method, kind, summary, params, snapshot?, chatSessionId, fingerprint, createdAt, status, answeredAt?, outcome?`), `AssistantAskStatus` (`waiting | running | done | failed | declined | stale`), `HeldForOwner`, `ASSISTANT_ASK_STALE_MS` (7 days), `ASSISTANT_ASK_DECLINE_MEMORY_MS` (1 day), `heldForOwnerMessage`, `AssistantAskAnswer`.
- `src/main/fork-assistant/assistant-ask-store.ts`: fork-store kind `'assistant.ask'` keyed by id `ask-<8 hex>`; `askFingerprint` (sha256 of method + key-sorted params), `queueAsk`, `heldMessage`, `readAsks`, `waitingAsks` (marks stale), `claimAsk(id, 'approve'|'decline')` (once), `finishAsk`.
- `src/main/fork-assistant/assistant-ask-hold.ts`: `holdsForOwner(method, rule)`, `askFirstRule(method)`, `AskFirstRule` (`summary`, `kind?`, `applies?`, `prepare?`, `snapshot?`, `recheck?`, `recipients?`, `run?`), `storedParams` (drops `botToken`, `callerSessionId`, `forkCallerToken`), `holdForOwner(request, context, announce, ...)`. Always-allow, explicit approval and the extra rule tables on `main` are area 06/14 additions.
- `src/main/fork-assistant/assistant-ask-announce.ts`: `noteAskInChat` (via `writeInChat`), `runtimeAskAnnouncer(runtime)` (`runtimeBotOwnerNotice(runtime).notify({ id: 'assistant-ask:<id>', ... paneKey })`).
- Hook into upstream `src/main/runtime/rpc/dispatcher.ts` `invokeUnary`: after the guarded context, `const held = await holdForOwner(request, context, runtimeAskAnnouncer(runtime)); if (held) return ...`.
- CLI: `src/cli/output/command-result-output.ts` prints the held message instead of a normal result.
- IPC `forkBots:listAsks`, `forkBots:declineAsk` in `src/main/ipc/fork-bots/assistant-ask-handlers.ts` `registerAssistantAskHandlers(ipc, runtime)`, main-frame only; registered from `bot-chat-project-handlers.ts`; the channels must be listed in `bot-chat-project-channels.ts` (7838a9dde0b) because that group loads lazily on its listed channels. Preload `listAsks`/`declineAsk` in `src/preload/api/fork-bots/fork-bots-api.ts` and `fork-bots-bridge.ts`. Renderer `components/fork-assistant/AssistantAsksSection.tsx` in upstream `components/bots/BotActivityPanel.tsx`.
- 38a129ff717 broke a 29-file import cycle (52 no-cycle warnings in CI): `heldMessage` moved to the ask store, the owner call to `assistant-owner-call.ts`, the calendar line to `assistant-owner-calendar.ts`; `askFirstRule` reads rule tables at call time and `ownerCall` lazy-imports the dispatcher. Also touched `assistant-tool-hold.ts`, `assistant-outside-turns.ts`, `assistant-review-changes(.test).ts` imports.

**Tests**: `src/main/fork-assistant/assistant-ask-hold.test.ts`.

**Commits**: `0ef91fdaecb`, `7838a9dde0b` (channel list), `38a129ff717` (cycle fix).

Per-commit notes:

- `0ef91fdaecb`: adds the ask store, `assistant-ask-hold.ts`, the announcer, the hold call in `dispatcher.ts`, the list and decline IPC handlers, and `AssistantAsksSection.tsx` in `BotActivityPanel.tsx`.

**Removals / upstream behaviour altered**: The dispatcher can return a held result instead of running a command, for the assistant only.

**Gotchas**: Keep the hold after `guardedRpcCallContext` so refused calls are refused, never queued. Watch the import graph: rule tables import modules that load the dispatcher.

---

## 18. Approve an ask in the window; Orca runs it once (A20)

**What**: Approve, from the window's main frame only, claims the ask once, rechecks its target when its kind keeps a snapshot, and runs the stored command through Orca's own dispatcher as the owner. The asking chat gets Orca's line: done, failed, or not done because the target changed.

**Why**: Plan 5.2 / 17.1 (file comments).

**How**: `src/main/fork-assistant/assistant-ask-run.ts` `runApprovedAsk(ask, call, store?)`. `src/main/fork-assistant/assistant-owner-call.ts` `ownerCall(runtime, asChat?)` dispatches with `{ caller: DESKTOP_RPC_CALLER }`, `authToken: 'assistant-ask'`, `ORCHESTRATION_CONTRACT_VERSION` and a fresh `orchestrationRequestId`, one lazily built `RpcDispatcher` per runtime (`DEFAULT_RPC_DISPATCH_CONFIG`). IPC `forkBots:approveAsk` in `assistant-ask-handlers.ts` (returns `{ ok: false, message }` when the run failed); channel listed in `bot-chat-project-channels.ts`; runtime passed through `register-core-handlers/lazy-rare-ipc-handlers.ts` and `register-core-handlers.ts`; preload `approveAsk`; Approve button in `AssistantAsksSection.tsx`.

**Tests**: `src/main/fork-assistant/assistant-ask-hold.test.ts` (approve cases).

**Commits**: `88b7c6d6edb`.

Per-commit notes:

- `88b7c6d6edb`: adds `assistant-ask-run.ts` and the `forkBots:approveAsk` IPC handler with its channel and preload entry, plus an Approve button in `AssistantAsksSection.tsx`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Approval runs as the desktop caller, so every owner check passes; the stored params must never carry caller identity (`storedParams`).

---

## 19. A call with the assistant's token acts only as the assistant (A21)

**What**: For a call made with the assistant's caller token, any `botToken` (Google bot token), `callerSessionId`, or (for `connector.act|reply|react`) `sessionId` in params must also resolve to the assistant; otherwise `assistant_acts_as_another`.

**Why**: Plan 5.4 / 17 (file comment): some commands take who acts from their params.

**How**: `src/main/fork-assistant/assistant-acts-as.ts`: `ACTING_FIELDS`, `assertAssistantActsAsItself(request, context, assistant?, fields?)` using `botToolRelay.botOf` and `forkBotOfSession`. Called in `guardedRpcCallContext` right after `setForkCaller`.

**Tests**: `src/main/fork-assistant/assistant-acts-as.test.ts`.

**Commits**: `24a2fc723e1`.

Per-commit notes:

- `24a2fc723e1`: adds `assistant-acts-as.ts` with `assertAssistantActsAsItself`, called from `rpc-call-context.ts`, refusing params that name a bot or chat other than the assistant.

**Removals / upstream behaviour altered**: None for other bots.

**Gotchas**: Depends on a2cdd2f4a04 (token on every call).

---

## Coverage

36 of 36 commits owned by this file referenced and described in a prose clause (checked by script against the Appendix A rows for this section). `def910903f2` (area 02 §11a) is cited in §10 as superseding the A10 click behaviour.

## Unverified

- The design document behind "Decision 33/35/36/40" and "Plan N.N" is not in the repo; reasons above come from code comments and commit bodies only.
- Exact upstream lines replaced in `bot-groups.ts`, `google.ts`, `bots-google-setup*.ts`, `bots-tools-host-mcp.ts`, `worker-approval-access.ts` and `bot-typed-in-orca.ts` were taken from the A03 commit stat and greps for `isOwnerRpcCaller`/`deviceTypedAsOwner`, not read line by line.
- Which upstream test file holds the `SidebarBotsEmptyState` case (e93f8f4dad1) was not located.
