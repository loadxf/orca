# 03. Bot callers, project settings, hierarchy and handovers

This area does four things. It gives Orca a way to know which bot, and which chat, is making a CLI or RPC call. It adds owner-only bot settings for each project on top of that. It uses those settings to keep bot-to-bot work inside a project. And it adds a shared room per project.

Caller identity works through tokens. Each bot chat gets a secret caller token, and so does each worker a bot chat starts. The CLI sends the token. The RPC dispatcher resolves it into a `ForkCaller` (`owner`, `bot` or `unknown`). A fixed list of "gated" methods refuses any agent that has no valid token.

The settings built on top are:

- a default computer and a computer per project;
- the bots assigned to a project;
- project instructions;
- a leader and "reports to" lines;
- the projects each bot belongs to.

The settings are stored in the fork store, and only the owner can change them. A bot can file its own chat under a project with `orca bot file`. Joining a project it is not on takes the owner's approval on a "Join project" card. Filed chats get a per-turn project note.

Handovers between bots, meaning orchestration handoffs and questions, are limited three ways:

- they reach only the project's bots;
- a chain can go at most 4 hops deep;
- one original request allows at most 12 handovers.

Each project with bots gets a room (an Orca bot group) whose roster follows its settings. Mentions in that room have their own budget.

Item ids: B14-B16 and B20-B32, followed by later unnumbered fixes from PR #13 ("Fix the Bots and Assistant defects from the full scan"). The work landed mainly through PR #3. Comments cite "plan N.N" and "decision N" from a planning document that is not in the repo (see Unverified).

Dependencies on other areas:

- The fork store (`src/main/fork-store/fork-store.ts`: `getActiveForkStore`, `getActiveForkStoreFor`, and `ForkStore.read`/`write`/`delete`/`list`/`prune` with an optional `projectId` per record).
- Owner pairing (`isOwnerRpcCaller` in `src/main/fork-pairing/owner-caller.ts`).
- Chat filing and IPC (area 02, B02).

Later areas reuse `forkCallerOf` heavily, for the assistant and memory. Their extensions of the token code (provider launch fences and envelope tokens in `fork-caller-tokens.ts`) are not described here.

Fork-store kinds introduced in this area:

| Kind                         | Key        | Value                                                        | projectId on record |
| ---------------------------- | ---------- | ------------------------------------------------------------ | ------------------- |
| `session-caller-grant`       | session id | `{botId, agent, at}` (capped at 1000, oldest pruned)         | no                  |
| `default-computer`           | `default`  | `{hostId}`                                                   | no                  |
| `project-computer`           | project id | `{hostId}`                                                   | yes                 |
| `project-bots`               | project id | `{botIds}` (max 32)                                          | yes                 |
| `project-instructions`       | project id | `{text}` (max 8000 chars)                                    | yes                 |
| `project-hierarchy`          | project id | `{leaderBotId, reportsTo: {botId: botId or null}}`           | yes                 |
| `bot-reports-to`             | bot id     | `{reportsTo}`                                                | no                  |
| `project-join-offer`         | offer uuid | `{botId, sessionId, chatId, firstOfChat, offeredAt, filed?}` | yes                 |
| `project-room`               | project id | `{groupId}`                                                  | yes                 |
| `bot-chat-project` (area 02) | chat id    | `{botId, filedAt}`                                           | yes                 |

Records written with a `projectId` follow project id changes. This comes from the fork store, per the B21 commit message.

---

## 1. Caller tokens per bot chat [B14]

**What**: Every bot chat session that the bots runtime launches gets a random secret token in its environment as `ORCA_FORK_CALLER_TOKEN`. The token names the bot and the chat. Processes shared with other chats drop it, the same way they drop the other caller-identity variables. A token stops working when its chat stops, when its tab is closed, when the chat is replaced (by `/new`, an agent change or a model switch), and when the bot is deleted. Only chats that the bots runtime itself started are minted a token. A chat that someone else opens in a bot's home folder does not get one.

**Why**: "The tool relay's token is one per bot, so a call carrying it cannot prove which chat made it." The fixes followed from these problems:

- `c08d1a8bc1a`: any chat in a bot's home got the bot's credential.
- `00873598896`: tokens outlived their chat, for example in a background process or a copy in a file.
- `694e6762a16`: closing the tab left the token working.

**How**:

- `src/shared/fork-bots/fork-caller-token-env.ts`: `FORK_CALLER_TOKEN_ENV = 'ORCA_FORK_CALLER_TOKEN'` and `readInjectedForkCallerToken(env)`.
- `src/main/fork-bots/fork-caller-tokens.ts`: a singleton `forkCallerTokens` (`ForkCallerTokens`). It keeps tokens in memory as sha256 hash to `ForkCallerGrant {botId, sessionId, agent, launchFence?}`. Its methods are `mint` (one token per session per run), `resolve`, `envFor(sessionId)`, `revokeSession` and `revokeBot`.
- `src/main/fork-bots/fork-session-grants.ts` persists which sessions are the bot's under the fork-store kind `session-caller-grant`, so a relaunch after a restart mints again. It provides:
  - `recordBotChatGrant(sessionId, botId)`. Upstream `startBotSession` in `src/main/bots/bot-chat-session.ts` calls it before the first launch, for Home, side chats, threads, runs, requests, room members and continuations.
  - `mintForkCallerTokenAtLaunch(sessionId, liveBot, homeBot)`. Upstream `src/main/bots/bot-structured-session-wiring.ts` calls it on every launch. It mints for a recorded session, for its `/clear` root (`forkSessionGrantAtLaunch` with `createChatOrcaSessionIdResolver`), or for the bot's current `chatSessionId`, which it records lazily for older chats.
  - `retireChatGrant(sessionId)`, called from upstream `src/main/bots/bot-chat-replacement.ts` and from `fork-continue-with-model.ts`.
  - `revokeBotGrants(botId)`, called from upstream `src/main/runtime/rpc/methods/bots-tools.ts` when a bot is deleted.
- Env injection: upstream `src/main/runtime/agent-session/environment/structured-session-child-env.ts` (`childIdentity`) spreads `forkCallerTokens.envFor(sessionId)`. Upstream `src/shared/agent-session/lifecycle/launch/agent-session-caller-env.ts` adds `FORK_CALLER_TOKEN_ENV` to the caller-identity variables that shared processes strip.
- Revocation on stop:
  - upstream `src/main/runtime/agent-session/lifecycle/structured-agent-session-close.ts` calls `forkCallerTokens.revokeSession(sessionId)` (`00873598896`);
  - upstream `src/main/runtime/rpc/methods/structured-sessions/conversation/structured-agent-session-close-method.ts`, for the tab close `agentSession.close`, also revokes unless a bot thread or run keeps working (`694e6762a16`).

**Tests**: `src/main/fork-bots/fork-caller.test.ts`, which includes "gives a token only to a chat recorded as the bot's, not to any chat in its home" and "refuses a stopped chat's token; its relaunch gets a new one".

**Commits**: `b4c00c2ed2c` (feature), `c08d1a8bc1a` (fix: only chats the bots runtime started, recorded in the fork store), `00873598896` (fix: revoke on stop, on replace and on bot delete), `694e6762a16` (fix: revoke on tab close).

Per-commit notes:

- `c08d1a8bc1a`: adds `fork-session-grants.ts`, calls `recordBotChatGrant` from `startBotSession` and `mintForkCallerTokenAtLaunch` from the launch wiring, so only recorded chats, their `/clear` successors or the bot's current Chat get a token.

**Removals / upstream behaviour altered**: None removed. Upstream launch, close and replacement paths each gain one fork call.

**Gotchas**: Replay `fork-session-grants.ts` together with `b4c00c2ed2c`. The final shape mints only from recorded grants, and the intermediate "mint for any chat in the home" shape is a security hole. Hot spots: `bot-structured-session-wiring.ts` and `bot-chat-session.ts`.

---

## 2. Workers inherit the bot's token only from a proven start [B15]

**What**: A worker (orchestration Dispatch) started from a bot's chat, at any depth, gets its own token. That token names the bot and is marked `agent: true`. This happens only when the worker-start call itself carried a token minted for the Dispatch's creator chat, compared at the `/clear` root. A start without a token still works, but its worker has no bot. The worker's grant is persisted, so it survives a restart, and a worker chat continued on another model (B48) keeps it.

**Why**:

- `94263121481`: "A worker inherited the bot of its Dispatch's creator chat, and that chat came from the session id the caller named, which proves nothing."
- `cc4fd5ceb12`: "A worker's caller token lived only in memory... lost the token on a relaunch after a restart, and a worker chat continued on another model (B48) started with none."

**How**:

- `forkCallerTokens.noteDispatch(dispatchId, creatorSessionId, starter)` is called from upstream `src/main/runtime/rpc/methods/orchestration/worker/start/local-worker-start-dispatch.ts`. `starter` is the `ForkCaller` that upstream `worker-start-method.ts` passes as `forkCaller: forkCallerOf(ctx)` and threads through `local-worker-start.ts` (field `forkCaller?: ForkCaller`).
- `grantDispatchWorker(dispatchId, sessionId)` in `fork-session-grants.ts` mints (`mintForDispatchWorker`) and records. It is called from upstream `orchestration/structured-workers/orchestration-structured-worker-session.ts` before the worker launches.
- `carrySessionGrant(store, from, to)` is used by `fork-continue-with-model.ts` (area of B48).

**Tests**: `fork-caller.test.ts`: "refuses a deleted bot token and lets a dispatched worker carry its bot as an agent" and "gives a worker no bot when its start named the bot chat without that chat's token".

**Commits**: `5a771c0a147` (feature; superseded in its "creator chat by named session id" lookup by `94263121481`), `94263121481` (fix: proof by token), `cc4fd5ceb12` (fix: persisted grant, carried across model switch).

Per-commit notes:

- `5a771c0a147`: adds dispatch tracking to `fork-caller-tokens.ts`, notes the Dispatch in `local-worker-start-dispatch.ts`, and mints a worker token naming the creator chat's bot, marked as an agent, in `orchestration-structured-worker-session.ts`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: `cc4fd5ceb12` touches `fork-continue-with-model.ts`, which belongs to a later area. Apply its grant-carry lines only after that file exists.

---

## 3. Gated commands and the fork caller [B16]

**What**: A fixed set of bots RPC methods is "gated". An agent's call (the `orca` CLI run inside an agent) must carry a valid caller token for those methods. Without one it is refused with `fork_caller_token_required`. A non-owner, non-agent caller, such as a paired desktop or a phone not marked as the owner's, is refused with `fork_owner_only`. The person in the app, or on an owner phone, needs no token. A deleted bot's tokens stop working. Handlers read who the caller is through `forkCallerOf(context)`. The token is attached only to calls to this computer's runtime, never to a paired host. `orca agent send` into another bot's chat is covered in section 10.

**Why**:

- `89ed6fe9b20`: handlers get a copy of the context (`{ ...context }`), so a caller kept in a WeakMap was lost, "every bot call with a valid token read as the owner's, passing the owner-only checks."
- `f80fce4b6f9`: "a call made with --environment carried this host's secret to the paired host."

**How**:

- `src/shared/fork-bots/fork-gated-methods.ts` holds `FORK_GATED_RPC_METHODS`. The originals were the memory edit/history/undo/forget methods and `bots.chats`, `bots.chats.search`, `bots.chatTree` and `bots.chats.own`. Every later setter in this area was added: `bots.fork.chatPanes`, `bots.fork.set*` settings, `bots.fork.fileChat`, `bots.fork.approveProjectJoin`. Later areas added more. The file also holds `FORK_CALLER_TOKEN_PARAM = 'forkCallerToken'`.
- `src/main/fork-bots/fork-caller.ts`:
  - `ForkCaller`, `resolveForkCaller(method, rawParams, caller, envelopeToken?)`, `setForkCaller` and `forkCallerOf`.
  - The judged caller is stored on the context under a private enumerable `Symbol('forkCaller')`, so that context copies keep it (`89ed6fe9b20`).
  - A context that was never judged reads as `owner` only for an owner caller, otherwise as `unknown`.
- Hook point: upstream `src/main/runtime/rpc/rpc-call-context.ts`, `guardedRpcCallContext`, calls `setForkCaller(context, resolveForkCaller(request.method, request.params, context.caller, request.forkCallerToken))` before any other fork guard.
- `src/main/fork-bots/fork-owner-only.ts` holds `FORK_OWNER_ONLY = 'fork_owner_only'` and `assertForkOwner(caller, what)`.
- CLI:
  - `src/cli/runtime/fork-caller-token-params.ts` provides `withForkCallerToken(envelope)`, which adds `forkCallerToken` from the env.
  - It is applied only on the local runtime request in upstream `src/cli/runtime/client.ts`, so a paired-host call never carries it (`f80fce4b6f9`). Recovery commands are built without it.
  - In the first version the token went into the params of gated calls. It now rides in the request envelope on every local call. The params path is still accepted from older CLIs.
- `src/main/runtime/rpc/methods/bots-tools.ts` revokes a deleted bot's tokens.

**Tests**: `src/main/fork-bots/fork-caller.test.ts`: "refuses an agent with no token or an unknown one on every gated command", "never asks the person in the app for a token", and "keeps who called on the copy of the call context a handler gets".

**Commits**: `fefa4967c75` (feature), `89ed6fe9b20` (fix: symbol on context, never-judged agent is `unknown`), `f80fce4b6f9` (fix: token only to the local runtime).

Per-commit notes:

- `fefa4967c75`: adds `fork-gated-methods.ts`, `fork-caller.ts` with its test, the CLI's `fork-caller-token-params.ts`, the `rpc-call-context.ts` hook, and token revocation on bot delete in `bots-tools.ts`.

**Removals / upstream behaviour altered**: Agents can no longer call the gated upstream methods (`bots.chats`, `bots.chatTree`, memory edits) without a token.

**Gotchas**:

- `rpc-call-context.ts` is an upstream hot spot.
- When adding a fork setter, add it to `FORK_GATED_RPC_METHODS` and call `assertForkOwner(forkCallerOf(context), ...)` in its handler.
- Never key per-call state by the context object.

---

## 4. One change signal for fork bots data [B20 refactor]

**What**: Every change to fork bots data (chat filings and project settings) raises one in-process signal. The windows hear it as the IPC event `forkBots:changed` and re-read what they show. Repo and project-list changes send a separate signal, which only the room sync hears (`e408373dd04`).

**Why**:

- `d2716d85e48`: "Project settings (B20-B24) change from runtime calls, not the filing IPC, so the window push moves to a shared fork signal both can raise."
- `e408373dd04`: "Every repo metadata change fired `forkBots:changed`, which ran a room sync and made every window re-read the fork's settings."

**How**:

- `src/main/fork-bots/fork-bots-changed.ts` provides `onForkBotsChanged`/`notifyForkBotsChanged` and `onForkProjectsMayHaveChanged`/`notifyForkProjectsMayHaveChanged`.
- `registerForkBotsHandlers` (area 02) forwards the first signal to windows.
- Upstream `src/main/ipc/repos/repos-changed-notification.ts` and `src/main/runtime/workspaces/catalog/runtime-workspace-change-events.ts` call `notifyForkProjectsMayHaveChanged()`.
- Upstream `src/main/runtime/rpc/methods/bots.ts` (bot delete) calls `notifyForkBotsChanged()` (`26780725b22`).
- Renderer: `src/renderer/src/components/fork-bots/use-fork-bots-settings.ts` subscribes through `window.api.forkBots.onChanged` and re-reads `bots.fork.settings`.

**Tests**: None specific.

**Commits**: `d2716d85e48`, `e408373dd04` (later split of the repo signal), `26780725b22` (bot and project deletion now fire it; see section 12).

**Removals / upstream behaviour altered**: None.

**Gotchas**: Do not let repo-change events fire `notifyForkBotsChanged`. That makes every window re-read and re-runs the room sync.

---

## 5. Default computer and per-project computer [B20, B21]

**What**:

- Settings > Bots gains "Default computer". It lists the computers Orca knows and marks the ones other than this computer as not available for bots yet, and the host refuses them.
- Project Settings gains a fork-owned Bots section. Its Computer setting picks among the computers the project is set up on; empty means the default. A project whose computer is not this one says bots are not available there.
- Both settings are owner-only.

**Why**: "bots run on this computer only for now (decision 29)" (B20). `154fd791d97`: the default computer list rendered every known computer as eager Select items, and "a large SSH config can hold thousands". It now uses the bounded `HostCombobox`, "as the host-list render ratchet asks".

**How**:

- `src/main/fork-bots/fork-computers.ts`:
  - kinds `default-computer` (key `default`) and `project-computer`;
  - `readDefaultComputer`, which falls back to `LOCAL_EXECUTION_HOST_ID`;
  - `setDefaultComputer`, which refuses non-local hosts with `computer_not_available_for_bots`;
  - `readProjectComputerChoice`, `projectComputer` and `projectBotsRunHere`;
  - `setProjectComputer`, which refuses a host the project is not set up on with `computer_not_set_up_for_project`.
- `src/shared/fork-bots/fork-project-computer.ts`: `effectiveProjectComputer({chosen, defaultComputer, setupHostIds})` and `projectComputerRunsBots`.
- RPC methods in `src/main/runtime/rpc/methods/fork-bots-settings-methods.ts` (`FORK_BOTS_SETTINGS_METHODS`, spread into `FORK_BOT_METHODS`):
  - `bots.fork.settings`, which returns `ForkBotsSettings` from `readForkBotsSettings` in `src/main/fork-bots/fork-bots-settings.ts`;
  - `bots.fork.setDefaultComputer` and `bots.fork.setProjectComputer`.
  - `forkSettingsOf(runtime)` builds `{store, catalog: ForkBotsHost}` from `runtime.requireStore()`.
- Params: `src/shared/fork-bots/fork-bots-settings-params.ts`. Types: `src/shared/fork-bots/fork-bots-settings-types.ts`. Both are added to `rpc-params-catalog.generated.ts`.
- Renderer:
  - `ForkDefaultComputerSetting.tsx` is mounted in upstream `src/renderer/src/components/settings/bots/BotsSettingsPane.tsx`.
  - `ForkProjectBotsSection.tsx` is mounted in upstream `src/renderer/src/components/settings/page/settings-project-section-renderer.tsx`.
  - `use-fork-computers.ts` (`useForkComputers`) and `use-fork-bots-settings.ts` (`useForkBotsSettings`, `writeForkBotsSetting`, `forkRefusalText`).

**Tests**: The host-list render ratchet (a repo check whose file I did not locate) forced `154fd791d97`.

**Commits**: `1ae85a413e6` (B20), `32a37adf959` (B21), `154fd791d97` (B20 fix: `HostCombobox`).

Per-commit notes:

- `1ae85a413e6`: adds `fork-computers.ts` (default computer), `fork-owner-only.ts`, `fork-bots-settings-methods.ts`, and the `ForkDefaultComputerSetting.tsx` control mounted in `BotsSettingsPane.tsx`.
- `32a37adf959`: adds the `project-computer` kind and setters, `fork-project-computer.ts`, `fork-bots-settings.ts`, and the `ForkProjectBotsSection.tsx` section in project settings.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Every later project setter checks `projectBotsRunHere`, so replay this first. Use `HostCombobox` for any host list.

---

## 6. Project assigned bots, instructions, bot-side projects [B22, B23, B24]

**What**:

- A project's Bots section lists this computer's bots with a checkbox each; at most 32 can be assigned (B22).
- It also has an Instructions field with save and revert, up to 8000 characters (B23).
- A bot's settings gain a Projects group with a switch per local project. It edits the same per-project list (B24).
- All three are owner-only, and only for projects whose computer is this one.
- Quick toggles are queued in order, and each one applies to the list the host last answered. A refused write re-reads the settings, and only bots that still exist are sent.

**Why**:

- B23: owner-only "so one bot cannot rewrite what the others are told".
- B24: "one record holds the truth".
- `d6f6af13291`: after a bot was deleted, the stale list was re-sent and every toggle failed with `bot_not_on_this_computer`, and two quick toggles lost the first.
- `85df96eec11`: a failed toggle was re-sent by the next one, and the pending toggles leaked across projects.

**How**:

- `src/main/fork-bots/fork-project-bots.ts`:
  - kind `project-bots`;
  - `ForkBotsHost` (a `ProjectCatalog` plus `getBots`);
  - `readProjectBotIds`, and `readAssignedBots`, which returns live bots and nothing when the project is not local;
  - `setProjectBots`, with errors `project_bots_full`, `project_not_on_this_computer` and `bot_not_on_this_computer`;
  - `readBotProjectIds` and `setBotProject`.
- `src/main/fork-bots/fork-project-instructions.ts`: kind `project-instructions`, `readProjectInstructions` and `setProjectInstructions` (error `project_instructions_too_long`).
- Constants `MAX_PROJECT_BOTS = 32` and `MAX_PROJECT_INSTRUCTIONS_LENGTH = 8000` are in `fork-bots-settings-types.ts`.
- RPC methods: `bots.fork.setProjectBots`, `bots.fork.setProjectInstructions` and `bots.fork.setBotProject`.
- Renderer:
  - `ForkProjectAssignedBots.tsx` holds the toggle queue: per-project `queue` state, a `writes` promise chain, and `withToggles(base, toggles)` applied to `currentForkBotsSettings()`.
  - `ForkProjectInstructions.tsx`.
  - `ForkBotProjectsGroup.tsx`, mounted in upstream `src/renderer/src/components/bots/settings-view/BotSettingsRoot.tsx`.

**Tests**: `src/main/fork-bots/fork-project-settings-owner-only.test.ts` ("Section 15 test"), which covers assigned bots and instructions.

**Commits**: `52141ae84d0` (B22), `54da0e4d396` (B23), `0c6a16d0787` (B24), `d6f6af13291` (fix: live bots, chained writes, resync on failure), `85df96eec11` (fix: queued toggles per project, applied to the last host answer).

Per-commit notes:

- `52141ae84d0`: adds `fork-project-bots.ts`, the `bots.fork.setProjectBots` method, `ForkProjectAssignedBots.tsx`, and the owner-only test `fork-project-settings-owner-only.test.ts`.
- `54da0e4d396`: adds `fork-project-instructions.ts`, the `bots.fork.setProjectInstructions` method, `ForkProjectInstructions.tsx`, and instruction cases in the owner-only test.
- `0c6a16d0787`: adds `readBotProjectIds` and `setBotProject`, the `bots.fork.setBotProject` method, and `ForkBotProjectsGroup.tsx` mounted in `BotSettingsRoot.tsx`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: The renderer must never send a stored list unfiltered, because deleted bots make the host refuse it.

---

## 7. `orca bot file`: a bot files its own chat [B25]

**What**: `orca bot file --project <name or id>` runs `bots.fork.fileChat`, which is gated. Only a bot's own chat can run it, with its token: not a worker (`agent: true`) and not the owner. It files only the calling chat, and a `/clear` successor files its lineage root. If the project was named in the chat's first turn, that chat is filed. If it was named later, a new chat is started under the project, its tab is shown, and the bot is told to hand the work over with `orca orchestration send ... --chat <new>`. A name shared by two projects is refused with both listed. A project not on this computer is refused. Bots learn the command from one line in their preamble's Tools section.

**Why**: Plan 6.3 and decision 4, per the commit message. The handover "leaves the request's link in the original".

**How**:

- CLI: `src/cli/fork-bots/bot-file-spec.ts` (`FORK_BOT_COMMAND_SPECS`, path `['bot','file']`) is merged into upstream `src/cli/specs/bot.ts`. `src/cli/fork-bots/bot-file.ts` holds the handler, wired through upstream `src/cli/bots/bot-handler-groups.ts`.
- Main:
  - `src/main/fork-bots/fork-file-chat.ts`: `fileCallerChat(deps, caller, named)`, `fileChatOnto(deps, bot, project, chat)` and `startFiledChat`, with errors `fork_file_chat_bot_only` and `project_join_card_not_shown`.
  - `fork-filing-project.ts`: `filingProject(store, catalog, named)`, which matches by id or by case-insensitive name, with errors `project_name_ambiguous`, `project_not_found` and `project_not_on_this_computer`.
  - `fork-chat-running-turn.ts`: `readCallerChatTurn` and `runningTurnOf`. These read the journal's running turn and `firstOfChat`, with error `no_running_turn`.
- RPC: `src/main/runtime/rpc/methods/fork-bots-file-methods.ts` (`FORK_BOTS_FILE_METHODS`). Types are in `src/shared/fork-bots/fork-file-chat-types.ts` (`ForkFileChat`, `ForkFileChatResult` with `outcome: 'filed' | 'new-chat' | 'join-card'`).
- Preamble: `src/main/fork-bots/fork-bot-tools.ts` (`forkBotTools(cli)`) is spread into the Tools section in upstream `src/main/bots/bot-preamble.ts`.

**Tests**: Covered through `fork-project-join.test.ts` (section 8).

**Commits**: `c8317bdc594`.

Per-commit notes:

- `c8317bdc594`: adds the `bot file` CLI spec and handler, `fork-file-chat.ts`, `fork-filing-project.ts`, `fork-chat-running-turn.ts`, the `bots.fork.fileChat` method and the preamble Tools line.

**Removals / upstream behaviour altered**: None.

**Gotchas**: The handover message that `fileChatOnto` returns is checked by the B29 rule "a bot's own chats are exempt" (section 10). Keep the two in step.

---

## 8. Join approval card [B26]

**What**: Filing under a project the bot is not on joins it at once only when two things hold. First, every message of the running turn was typed by the owner at this computer's Orca window. Second, one of them names the project as a whole word, and that name is not shared with another project. Otherwise the chat gets a "Join project" card, and nothing is filed until the owner approves. Approve runs `bots.fork.approveProjectJoin`, which is gated and owner-only. It assigns the bot, files the chat (or starts a new one), and tells the bot. "Not now" answers Dismiss, as other offer cards do. The phone shows only the host's status line.

There is one open request per chat and project, and it expires after a week. A failed approval keeps the request, along with what was already filed, so it can be approved again. A second Approve while one is running is refused. A refused approval gives the card back with the host's sentence, shown once. A request that is no longer open shows "No longer open" and drops its Approve button.

**Why**: The rule comes from decision 13 and plan 5.2. The fixes:

- `d2ae089a8f3`: "A bot could pass either project's id while the owner's message only named the shared label."
- `19a1715b2fb`: Approve deleted the request before filing, so a failure stranded it.
- `d2176ed2723`: no dedupe or expiry.
- `1f527814c13`: a host error read as "may have reached the bot", so the card showed Joined.
- `b27b8cc334c`: there were duplicate generic toasts.

**How**:

- `src/main/fork-bots/fork-project-join.ts`:
  - kind `project-join-offer`;
  - `namesProject(text, project)`, a Unicode word-boundary regex;
  - `joinsWithoutApproval(turn, project, projects)`, which uses `personSendsOf` and `typedInOrcaByOwner` from upstream `src/main/bots/bot-typed-in-orca.ts`;
  - `recordProjectJoinOffer`, which prunes expired offers with `store.prune` and dedupes by bot, session, chat and project;
  - `PROJECT_JOIN_OFFER_TTL_MS` (7 days);
  - `approveProjectJoin`, `recordProjectJoinFiled` and `finishProjectJoin`, with error `project_join_offer_gone`.
- Card schema: `src/shared/fork-bots/fork-project-join-card.ts` holds `ForkProjectJoinCardSchema {botId, offerId, projectId, projectName}`, `forkProjectJoinBody` (a `status` journal item with `presentation: 'fork-project-join'` and a `forkProjectJoin` field) and `forkProjectJoinOf`. `fileCallerChat` writes the card into the chat with `host.appendAgentStart(destination, {body, messageId: 'fork-project-join:<offerId>'})`.
- Upstream hook points for the card:
  - `src/main/native-chat/agent-session-journal/journal-storage-bot-schema.ts` (the `forkProjectJoin` optional field);
  - `src/shared/agent-session/view/structured-agent-session-status-block.ts`;
  - `src/shared/native-chat/bot-cards/native-chat-bot-card-fields.ts` and `native-chat-bot-card-kind.ts` (kind `projectJoin`);
  - `src/renderer/src/components/native-chat/NativeChatBotCardSurface.tsx`, which renders `ForkProjectJoinChatCard`;
  - `mobile/src/session/native-chat/transcript/bot-cards/mobile-native-chat-bot-cards.tsx`, which shows text only.
- Approve flow: `fork-bots-file-methods.ts` keeps an in-flight `approvingJoins` set, calls `tellBotCardAnswer` (upstream `bots-offer-answer`), then `finishProjectJoin`.
- Renderer: `src/renderer/src/components/fork-bots/ForkProjectJoinChatCard.tsx` (`approveJoin`) returns `OFFER_REFUSAL_SHOWN`. That is exported from upstream `NativeChatOfferActions.tsx`, which skips its own refusal note when it sees it (`b27b8cc334c`).

**Tests**: `src/main/fork-bots/fork-project-join.test.ts` (the rule's cases and owner-only approval).

**Commits**: `50002b783d4` (feature), `d2ae089a8f3` (fix: shared name always takes the card), `19a1715b2fb` (fix: request stays until the bot is told; double Approve refused), `d2176ed2723` (fix: dedupe and one-week expiry), `1f527814c13` (fix: a refused approval frees the card), `b27b8cc334c` (fix: host sentence shown once, "No longer open").

Per-commit notes:

- `50002b783d4`: adds `fork-project-join.ts` with its test, the card schema `fork-project-join-card.ts`, `ForkProjectJoinChatCard.tsx`, the `bots.fork.approveProjectJoin` method and the journal and card-kind hooks.
- `d2176ed2723`: makes `recordProjectJoinOffer` return the open request for the same chat and project and prune offers older than `PROJECT_JOIN_OFFER_TTL_MS` (one week).

**Removals / upstream behaviour altered**: Upstream `NativeChatOfferActions` gains the `OFFER_REFUSAL_SHOWN` outcome.

**Gotchas**: The journal schema must accept the new field before any card is written. Otherwise the card is dropped on read.

---

## 9. Hierarchy: leader, reports-to, briefing per turn [B27, B28]

**What**: Each project names a leader among its assigned bots, plus a per-bot "reports to" override. The override wins over the bot's own default line, which is set in the bot's settings. Orca refuses:

- a loop, within the project or among the defaults;
- a line to a bot that is not on the project;
- a bot reporting to itself;
- a leader reporting to anyone.

The Bots section draws the result as a tree under the owner. All setters are owner-only, and refusals show the host's sentence.

A bot chat filed under a project, or a member session of the project's room, gets a project note with its next turn. The note contains the project's instructions, its leader, whom the bot reports to, who reports to it, and the rule "hand down, report up; answer the owner when chatting directly". It is sent again only when the note's content changes, and an "unfiled" note is sent once when the chat is unfiled.

**Why**:

- B28: "A chat reads its launch instructions only when its agent starts, so the note rides Orca's per-turn context."
- `2b16669e07d`: room members were never filed, so they answered without the note.
- `cd31b4ea1e5`: `setProjectLeader` did no loop check, and `effectiveHierarchy` broke only the first loop.

**How**:

- `src/shared/fork-bots/fork-hierarchy.ts`: `hierarchyLines`, `hierarchyLoop`, `effectiveHierarchy` (breaks every loop, dropping the line of the loop's first bot in project order), `reportsOf` and `hierarchyTree`.
- `src/main/fork-bots/fork-project-hierarchy.ts`:
  - kinds `project-hierarchy` (`{leaderBotId, reportsTo}`) and `bot-reports-to`;
  - `readProjectHierarchy`, `readProjectHierarchySettings` and `readBotReportsTo`;
  - `setProjectLeader`, `setProjectReportsTo` (choice `{botId} | 'none' | 'default'`) and `setBotReportsTo`;
  - errors `hierarchy_loop`, `bot_not_on_project`, `reports_to_self`, `leader_reports_to_owner` and `bot_not_found`.
- RPC methods: `bots.fork.setProjectLeader`, `bots.fork.setProjectReportsTo` and `bots.fork.setBotReportsTo`.
- UI: `ForkProjectHierarchy.tsx`, `ForkHierarchyTree.tsx` and `ForkBotChoiceSelect.tsx`.
- Briefing:
  - `src/main/fork-bots/fork-project-briefing.ts`: `forkProjectBriefing(store, host, {projectId, botId})` and `FORK_PROJECT_UNFILED_NOTE`.
  - `src/main/fork-bots/fork-project-turn-context.ts`: `withForkProjectBriefing(context, store)` wraps `plan` and `launchUpdate` of the structured-session turn context. It uses `withTurnNote` and remembers the last note per session in a `BoundedMap` of 2000 entries, kept in memory, so the note is re-sent after a restart. Room members resolve through `projectRoomFiling` (section 11).
  - Hook point: upstream `src/main/bots/bot-structured-session-wiring.ts` sets `turnContext: { ...withForkProjectBriefing(turnContext, deps.store), ... }`.

**Tests**: `src/shared/fork-bots/fork-hierarchy.test.ts` ("breaks every loop"); `fork-project-settings-owner-only.test.ts` ("...on the leader and reporting lines").

**Commits**: `6fbfed62254` (B27), `3b15d3af0c4` (B28), `2b16669e07d` (B28 fix: room members get the note), `cd31b4ea1e5` (fix: leader loop check, every loop broken).

Per-commit notes:

- `6fbfed62254`: adds `fork-hierarchy.ts`, `fork-project-hierarchy.ts`, the three hierarchy setter methods, and the `ForkProjectHierarchy`, `ForkHierarchyTree` and `ForkBotChoiceSelect` components.
- `3b15d3af0c4`: adds `fork-project-briefing.ts` and `fork-project-turn-context.ts`, and wraps the turn context in `bot-structured-session-wiring.ts` with `withForkProjectBriefing`.

**Removals / upstream behaviour altered**: Upstream's per-turn context now carries a fork note.

**Gotchas**: `2b16669e07d` depends on B31 (`fork-project-rooms.ts`), so replay it after section 11.

---

## 10. Handovers stay in the project, with limits [B29, B30]

**What**: A handoff or question sent from a chat filed under a project is refused in two cases:

- the receiving bot is not assigned to that project (`handover_bot_not_on_project`; the message names the project's bots);
- it is addressed with `--chat` to another bot's chat filed under a different project (`handover_chat_in_other_project`).

A bot's own chats are exempt. A new chat the request opens is filed under the same project before the receiving bot's first turn. Requests from unfiled chats, group rooms and paired computers go as before. Status mail is never refused.

Chains stop past depth 4 (`handover_depth_limit`) and once the original request has used 12 handovers across all bots (`handover_budget_limit`). The bot at the limit is told that nothing was sent and to ask its owner. A usage-limit continuation turn and a bot's worker continue the chain their chat is in. The project and the budget are re-checked in step with storing the request. `orca agent send` into another bot's chat, or into its agents, is refused unless the sender is the owner or the bot's own chat (`fork_send_needs_handover`).

**Why**:

- B30: "Orca recorded a bot request's depth in its chain but never compared it."
- `a912607d11a`: a runtime with no store threw on every request.
- `c0085f29252`: `--chat <id>` could cross projects.
- `85714627178`: parallel sends could both take the last handover.
- `75eb8be4ec5`: upstream's new `orca agent send` let one bot write straight into another's chat, skipping the handover path.

**How**:

- `src/main/fork-bots/fork-handover.ts`:
  - `forkSettingsIfReady(runtime)` returns null on `runtime_unavailable` or `fork_store_not_loaded`, but still throws other store errors (`a912607d11a`);
  - `forkHandoverProject`, `forkHandover(db, sender, read, send)`, `forkHandoverRecheck(..., reserved)` and `fileHandoverChat`.
- `src/main/fork-bots/fork-handover-limits.ts`:
  - `MAX_HANDOVER_DEPTH = 4` and `MAX_HANDOVERS_PER_REQUEST = 12`;
  - `continuedHandoverPlace`: a worker or a `NATIVE_CHAT_USAGE_LIMIT_CONTINUE_MESSAGE` turn continues the chat's newest chain, read from `bot_requests` joined with `messages`; a worker with no chain gets the root `dispatch:<id>`;
  - `assertHandoverWithinLimits`, which counts `bot_requests` rows by `root_key` with `purpose != 'status'`.
- Upstream hook points in `src/main/runtime/rpc/methods/orchestration/messaging/`:
  - `bot-request-chain.ts` calls `forkHandover`, and `forkHandoverRecheck` at store time;
  - `bot-request-conversation.ts` calls `fileHandoverChat` for a new chat;
  - `bot-request-send.ts` re-checks after waits.
- Agent send: `src/main/fork-bots/fork-agent-send.ts` (`assertForkMaySendToChat`, which uses `forkBotOfSession`) is called from upstream `src/main/runtime/rpc/methods/agent-conversations/agent-conversation-methods.ts`.

**Tests**: `src/main/fork-bots/fork-handover-limits.test.ts` ("stops a chain past four hops" and "stops one request after twelve handovers, through a usage-limit continue and a worker"). The messaging tests (`bot-status-note.test.ts` and its siblings) exposed `a912607d11a`.

**Commits**: `b98e1391e8f` (B29), `a912607d11a` (B29 fix: no store means no filings), `c0085f29252` (B29 fix: cross-project `--chat`), `75eb8be4ec5` (B29 fix: `orca agent send`), `a60810fb2c3` (B30), `85714627178` (B30 fix: re-check at store time).

Per-commit notes:

- `b98e1391e8f`: adds `fork-handover.ts` and hooks it into `bot-request-chain.ts`, `bot-request-conversation.ts` and `bot-request-send.ts` to refuse off-project bots and file new chats.
- `c0085f29252`: makes `forkHandover` also refuse, with `handover_chat_in_other_project`, a `--chat` target filed under another project unless the receiving bot is the sender's own bot.
- `a60810fb2c3`: adds `fork-handover-limits.ts` with its test (depth 4, budget 12) and calls `continuedHandoverPlace` and `assertHandoverWithinLimits` from `forkHandover`.
- `85714627178`: adds `forkHandoverRecheck` and calls it from `bot-request-chain.ts` when the request is stored or reserved, closing the parallel-send race.

**Removals / upstream behaviour altered**:

- Upstream bot requests gain refusals.
- Upstream `orca agent send` is restricted for non-owner callers that target a bot's chat.

**Gotchas**:

- The bot-request messaging files are upstream hot spots.
- The B19 default (area 02: no `--chat` opens a new chat) is what makes the project filing of new chats meaningful, so replay B19 first.
- `75eb8be4ec5` needs upstream's `orca agent send`, which arrived in a later upstream sync.

---

## 11. Project room [B31]

**What**: Each project with at least one assigned bot gets one Orca bot group as its room, named "<project> room".

- Its members follow the assigned bots, leader first.
- The default answering bot is the leader, or the first assigned bot when there is no leader.
- A project left with no bots retires its room: the members leave and the history stays. The same room returns when a bot is assigned again.
- If the owner deletes a retired room, a new one is made later.
- The room's own member controls are replaced by a note, and its reply picker is fixed.
- The host refuses roster, answerer and delete edits to a project room, though renaming is allowed.
- The room is listed first under its project in the sidebar, bold when unread.
- Rooms follow bot and project deletion.

**Why**: Plan 7 and decision 17 (cited in a comment). `26780725b22`: "Room sync ran only on `notifyForkBotsChanged`, which deleting a bot or a project never fired."

**How**:

- `src/main/fork-bots/fork-project-rooms.ts`: kind `project-room`, `readProjectRooms`, `writeProjectRoom`, `deleteProjectRoom`, `noteProjectRoomMembers` and `projectRoomFiling`.
- `src/main/fork-bots/fork-project-room-sync.ts`:
  - `startForkProjectRooms(groups, isCurrent)` is called from upstream `src/main/bots/bot-group-runtime.ts` once the groups start.
  - `wantedRoster` treats a deleted project as having no bots.
  - Sync goes through `groups.create` and `groups.update`.
  - Passes are serialised, with one more pass run if changes landed during a pass.
  - The sync listens to `onForkBotsChanged`, and to `onForkProjectsMayHaveChanged` only when the sorted set of project ids changed (`e408373dd04`).
- `src/main/fork-bots/fork-project-room-guard.ts`: `forkProjectRoomEdit(runtime, edit)` is called from upstream `src/main/runtime/rpc/methods/bot-groups.ts` on update and delete.
- IPC `forkBots:listProjectRooms` is added to the channel list, the handlers, the preload bridge and `ForkBotsApi`.
- Renderer:
  - `use-fork-project-rooms.ts` (`useForkProjectRooms`, `useIsForkProjectRoom`);
  - `ForkProjectRoomLine.tsx`, drawn in `ForkProjectChatsVirtualRow.tsx`;
  - `ForkProjectRoomMembersNote.tsx`, which upstream `BotGroupMembersDialog.tsx` uses;
  - upstream `BotGroupReplyPicker.tsx` is fixed for rooms.
  - `ForkProjectChatsRow.roomGroupId` and the row height in `viewport/virtual-rows.ts` were added here.
- Shared type: `src/shared/fork-bots/fork-project-room-types.ts` (`ForkProjectRoom`).

**Tests**: None specific.

**Commits**: `205a3c3aff4` (B31), `26780725b22` (fix: deletion fires the signal; a deleted project's room is retired), `e408373dd04` (fix: repo changes move rooms only when the project list changes).

Per-commit notes:

- `205a3c3aff4`: adds `fork-project-rooms.ts`, `fork-project-room-sync.ts`, `fork-project-room-guard.ts`, the `forkBots:listProjectRooms` channel, and the room line and members note components.

**Removals / upstream behaviour altered**: Upstream group edits (roster, reply mode, delete) are refused for project rooms.

**Gotchas**: Replay after B22 and B27. The room's leader comes from the hierarchy settings.

---

## 12. Room mention budget [B32]

**What**: In a room conversation the owner started, a bot naming another bot wakes it. Every bot a mention wakes under one owner post now counts against a budget of 12, the same as the handover budget. Past it, the room shows Orca's existing line "Paused after 12 hand-offs. Reply to continue." once, and wakes no one else until the owner posts again. The count comes from the room's own lines, in the room's queue, so a restart or a replayed turn end does not reset it. After the first count, each reply reads only the lines stored since the last count.

**Why**: "nothing limited the chain" (B32). `cbf1d34df93`: "Every bot reply that named members walked all of the room's lines since the owner's post again."

**How**: `src/main/fork-bots/fork-room-mention-limit.ts`:

- `MAX_ROOM_MENTIONS_PER_POST = 12`.
- `limitRoomMentions(groups, root, speaker, named)` returns `{named, stop}`.
- `stop` appends a line with id `mention-limit:<rootId>` and `pausedAfter`.
- Per-store counts are kept in a `WeakMap` of `BoundedMap` (500 entries), keyed by root post: `{woken, through}`.
- It reads lines by paging `roomMessages` (100 per page).

Hook point: upstream `src/main/bots/bot-group-mention-handoffs.ts` calls `limitRoomMentions` and runs `stop` in the room queue.

**Tests**: None specific.

**Commits**: `989ae220c2b` (B32), `cbf1d34df93` (fix: incremental count).

Per-commit notes:

- `989ae220c2b`: adds `fork-room-mention-limit.ts` and calls `limitRoomMentions` from `bot-group-mention-handoffs.ts`, running its pause line in the room queue.

**Removals / upstream behaviour altered**: Upstream room mentions were unbounded; they are now capped.

**Gotchas**: The pause line reuses upstream's `pausedAfter` message shape, so no new i18n key is needed.

---

## Coverage

41 of 41 commits for this section referenced, checked by script against the Appendix A rows for this section.

## Unverified

- "plan N.N" and "decision N" refer to a planning document that is not in the repo. Their content was not read.
- The "host-list render ratchet" that forced `154fd791d97` was not located by file name.
- The CLI handler body in `src/cli/fork-bots/bot-file.ts` and the wiring in `bot-handler-groups.ts` for `bot file` were not read line by line.
- That fork-store records carrying `projectId` follow project id changes is taken from the B21 commit message and the fork-store area; it was not re-verified here.
- The exact re-check placement in `bot-request-send.ts` (the comment near line 262) was not traced in full.
