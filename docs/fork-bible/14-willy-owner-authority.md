# 14. Willy owner authority (owner-chat parity with bots)

Willy is the built-in personal assistant bot (`assistantBotId()` / `isAssistantBot()` in `src/main/fork-assistant/assistant-mark.ts`). Before this area, Orca Blue fenced Willy hard. It could not create workspaces or projects, launch agents, dispatch tasks, type into other chats, take over workspaces, or start workers outside its home (`assistant-not-coding.ts`, `assistant-worker-fence.ts`). This area keeps those fences for background turns and unverified calls. It lifts them only during a **verified owner turn**: a live, unmixed Willy chat turn whose only input is a message the host itself saw the owner type, and which went to a provider process that Orca launched with a credential bound to that input. It also restricts bot offers (`orca bot create --offer`) to Claude Code, because a bot created from an offer starts with "No bots" memory sharing and only Claude Code chats can be fenced for that. The final shape on `main` comes from nine commits made on 2026-12-13. No PR records them; the reasons below come from code comments, error strings and test names.

The follow-up branch `loadxf/111-willy-owner-authority` is not merged into `main`. Another writer covers it, and nothing from it is described here.

## Trust model (read this first)

### Actors and credentials

| Term                | What it is                                                                                                                                                                                                                                                                                                                                                   | Where it lives                                                                                                                                                                                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fork caller token   | One random secret per bot chat session (and per agent a bot chat starts). A call that carries it proves which bot and chat made it.                                                                                                                                                                                                                          | `ForkCallerTokens` in `src/main/fork-bots/fork-caller-tokens.ts`, in memory only. It reaches the child through env `FORK_CALLER_TOKEN_ENV` (`src/shared/fork-bots/fork-caller-token-env.ts`), and is sent back as the envelope token or the `forkCallerToken` param (`FORK_CALLER_TOKEN_PARAM`). The value is never persisted or logged. |
| Provider credential | A fork caller token minted with `launchFence` set and prefixed `orca-provider.`. It is sealed to one provider acquisition (runtime fence plus spawn token).                                                                                                                                                                                                  | `ForkCallerTokens.bindProviderLaunch`, `providerLaunches` map                                                                                                                                                                                                                                                                            |
| `ForkCaller`        | Resolved caller: `{kind:'owner'}`, `{kind:'bot'} & ForkCallerGrant` (`botId`, `sessionId`, `agent`, optional `launchFence`), or `{kind:'unknown'}`                                                                                                                                                                                                           | `src/main/fork-bots/fork-caller.ts` (`resolveForkCaller`, `forkCallerOf`, `setForkCaller`)                                                                                                                                                                                                                                               |
| Owner-typed message | Journal message with `typedBy.by === 'host'`, or `typedBy.by === 'device'` where `isYourDevice(deviceId)` holds. It must have no `from`, `origin`, `asker`, `memorySource` or `automationRun`, must not be agent-stamped, and must match a person submission.                                                                                                | `typedInOrcaByOwner`, `typedInOrcaByPerson` in `src/main/bots/bot-typed-in-orca.ts`; `isYourDevice` in `src/main/fork-pairing/owner-rule.ts`                                                                                                                                                                                             |
| Owner send receipt  | The `agentSession.send` command receipt. When the sender is the host owner (`isOwnerRpcCaller`, not a plugin) and the chat is Willy's own, it carries `ownerInputFingerprint = agentSessionSendBodyFingerprint(sessionId, body)`.                                                                                                                            | `command-receipt-schema.ts` (`journal-row` and `queued-draft` variants), `journal-writer-effects.ts` (`JournalReceiptRowBinding.ownerInputFingerprint`), `structured-agent-session-mutation-plans.ts` (`sendPlan`, `submissionOrDraftReceipt`)                                                                                           |
| Taint               | Willy's chat read outside content: outside notes, `bots.items.*`, `files.search`/`files.read*` results that hit outside notes, or an Antigravity `fetch` tool call. Stored with a timestamp under fork-store key `assistant.taint`, keyed by the canonical chat id. It expires after `TAINT_MS` (`30 * 60_000`, 30 minutes; `assistant-always-allow.ts:14`). | `taintChat`, `assistantChatTainted` in `assistant-always-allow.ts`; `noteAssistantOutsideRead` in `assistant-outside-note-reads.ts`                                                                                                                                                                                                      |

### What proves a verified owner turn

Admission is decided in `resolveAssistantOwnerTurn(request, context, parsedParams)` (`src/main/fork-assistant/assistant-owner-turn.ts`). It runs only for candidate methods (see Feature 3). Every one of the following must hold:

1. The transport caller is `local-cli`, there is no plugin, and the fork caller is `kind:'bot'` with `botId === assistantBotId()`.
2. `forkBotOfSession(caller.sessionId)` names the same bot and the same `agent` flag. A token minted for a chat Orca does not record as the bot's own does not count.
3. Every session id named by the call resolves to the caller's own chat lineage through `createChatOrcaSessionIdResolver()`. That covers the orchestration caller session, `orchestrationCompatibilityEvidence.agentSessionId` and the `callerSessionId` param. A call that names another chat gets no admission.
4. For the bot's own chat (`!caller.agent`), the hosted running turn (`readHostedRunningTurn`) must exist and have messages, and `assistantProviderInput(store, caller, turn.messages, turn.submissions)` must return the active input:
   - The running turn contains exactly one message item.
   - That item's submission `clientMessageId` equals the operation id recorded for the current provider child (`noteAssistantProviderInput`).
   - The caller's token `launchFence` equals the fence that input was recorded under.
   - `assistantProviderInputCurrent` holds: the input is still the latest recorded for the session; the lease is `claimStatus === 'live'` with the same `runtimeFence` and `ownerProcess.spawnToken`; `forkCallerTokens.provesProviderLaunch(sessionId, fence, spawnToken)` holds; and the chat is not tainted.
   - The item is owner-typed, or, for a hand-over, `origin === 'took-over'`.
5. The chat was not tainted when the check started, and no named id differs from `caller.sessionId`.

The provider-input record behind step 4 is written only by the delivery loop (Feature 4). It requires all of the following:

- The session uses isolated assistant provider credentials (`usesAssistantProviderCredentials`): local host, no WSL, and provider `claude`, `antigravity`, or `codex` on win32 only. The bot is Willy with no `agent` flag, and the chat kind is not `outside`.
- The provider child was launched for exactly this input (`child.startedFor === clientMessageId`) and is used only once (`usedProviders` WeakSet).
- The input's body fingerprint matches a send remembered by `noteAssistantSend`. A send is remembered in two cases: the owner's send RPC whose receipt carries a matching `ownerInputFingerprint` (`rememberReceiptedOwnerInput`), or the host's own hand-over send from `bots.takeOver` (`bot-chat-session.ts`).

So the proof chain is: the owner typed it in Orca, the receipt was durably fingerprinted, a fresh provider process was spawned for that one input, that process holds a credential sealed to its fence and spawn token, and the call carries that credential.

### What each grant allows

`ownerAdmission` (a `WeakMap<ForkCaller, OwnerAdmission>`) records one of three kinds on the per-call caller object:

| Kind            | Set when                                                                                                                                                            | Effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `owner-turn`    | Bound input; the method is not an explicit-approval method; it is not a project-approval route, or it is a shared route                                             | `assistantOwnerTurn()` is true. `assertAssistantNotCoding` and `assistantStarting` (worker fence) step aside, so Willy may create worktrees, launch agents, dispatch, and type into other chats under the same access rules as any bot.                                                                                                                                                                                                                                                                                                                                                               |
| `shared-route`  | As `owner-turn`, and `usesSharedBotRoute()` holds                                                                                                                   | Also skips the ask-first hold (`holdForOwner` returns `null`) and the assistant settings guard. The real bot caller then reaches the shared handler: `BOT_ROUTES` (avatar uploads, `bots.fork.*` chat model and handoff routes, `repo.add`, `repo.create`, `repo.addRemote`); `projectHostSetup.create` and `projectHostSetup.setupExistingFolder` only with `hostId === LOCAL_EXECUTION_HOST_ID`; `bots.update` when every key is in `BOT_CONFIG_FIELDS` and none is human-only; `automation.create` with `agentId` and no `bot`; `automation.update` of a schedule whose saved target has no `bot`. |
| `approval-only` | Bound input on an explicit or project-approval method that is not shared; or an unbound turn where every message is owner-typed and the method could ask (`mayAsk`) | The dispatcher refuses the call with "This action needs approval in the Orca window." before the handler runs, on both unary and streaming paths. In `holdForOwner`, `explicit` disables Always Allow and skips `rule.applies`, so it always queues an ask the owner approves in the window.                                                                                                                                                                                                                                                                                                          |

Hand-over inputs (`bound.handover`) never get `ownerAdmission`. On `orchestration.workerStart` only, they set a task workspace (`setAssistantTaskWorkspace`) with `stillAuthorized = assistantProviderInputCurrent`. Worker starts may then target that one handed workspace.

Always human-only, whatever the turn (`assistant-explicit-approval.ts`):

- `HUMAN_BOT_ACTIONS`: `bots.create`, `bots.takeOver`, `bots.fork.setBotAgentRules`, `bots.fork.setBotSkill`, `bots.fork.setBotMemorySharing`, `bots.fork.setBotMemoryAgents`, `bots.fork.setBotProject`, `bots.fork.setProjectBots`, `bots.fork.approveProjectJoin`.
- `bots.update` that touches `slackMirror`, `members`, `addMembers` or `permissionMode` (`humanBotUpdate`). `bots.update` in `src/main/runtime/rpc/methods/bots.ts` also applies `ownerOnly` with the same message.
- `NEVER` in `assistant-always-allow.ts`: `bots.fork.setBotAgentRules` and `agentSession.respondToApproval` are never auto-allowed.
- Bot creation itself: Willy can only propose (`bots.createOffer`). The owner presses Create bot on the card.

### Failure modes (fail closed)

- Any check missing or false: no admission. The pre-area fences apply, and the call is refused with `ASSISTANT_NOT_CODING` or `ASSISTANT_WORKER_HOME_ONLY`, or held for an ask.
- Mixed turn (more than one message, or an event, mail, automation or agent-stamped message): no admission.
- Tainted chat: no admission. `bots.createOffer` is refused ("This chat read outside content…"). Task workspaces are dropped.
- Fork store unavailable: `assistantChatTainted` returns `true` for any session, so the chat counts as tainted.
- Provider not replaceable (open work, not idle): the old process keeps running. No input record is made, so a durable request falls back to an ask (test "asks for a durable request if the old provider could not be replaced…").
- Stale process: rebinding revokes the old session token. A later call with a retired `orca-provider.` or replaced legacy token on any local-CLI method throws `FORK_CALLER_TOKEN_REQUIRED` (`resolveForkCaller`).
- `readHostedRunningTurn` failure is caught and treated as no turn.
- In-memory state: tokens, provider launches, sends and inputs are lost on restart. The next owner input needs a fresh acquisition to be admitted again.

---

## Feature 1: Bot offers require Claude Code and start with no memory sharing

**What**: `bots.createOffer` (`orca bot create --offer`) accepts only `--agent claude` or no agent. The card it writes always records `agent: 'claude'`. Creating a bot from an offer with any other agent fails with "Bots created from an offer start with No bots memory sharing. Choose Claude Code to create this bot." The "No bots" memory setting is flushed to disk before the bot record exists. Desktop and mobile New bot forms opened from an offer show only Claude Code. Older cards that name another agent show an "incompatible" note, and the owner must review them in Edit.

**Why**: Recorded in strings and comments. "Bot offers require Claude Code because new bots start with No bots memory sharing" (`BOT_OFFER_AGENT_REQUIRED`). The `startBotWithNoSharing` comment says "A bot must never be discoverable without its restriction, even after an interrupted creation." The plan 5.2 comment adds that a bot must not reach memory it may not read by having a new bot made with the default. The test "rejects an unfenceable offer…" pairs this with `assertForkBotChatLaunchFenceable`: agents other than Claude cannot be memory-fenced.

**How**:

- `src/shared/bots/bot-proposal.ts`: adds `BOT_OFFER_AGENT = 'claude'` and `BOT_OFFER_AGENT_REQUIRED`. `botCreateOfferText` always names the agent and now ends "Open this chat in an updated Orca client to review the offer." Because `proposal.agent` is always set, `botCreateOfferBody` writes the card under the `botCreateOfferWithAgent` key (an existing mechanism: older builds read only `botCreateOffer`).
- `src/main/runtime/rpc/methods/bots-create-offer.ts`: throws `BOT_OFFER_AGENT_REQUIRED` for any other agent, stores `agent: BOT_OFFER_AGENT`, and changes the return message to "…on Claude Code with No bots memory sharing…".
- `src/main/bots/bot-new-record.ts`: `newBotRecord` became `async prepareNewBotRecord(input, now)`. For `fromOffer` it rejects any agent other than `BOT_OFFER_AGENT`, then `await startBotWithNoSharing(getActiveForkStore(), id)` before it returns the record. Its caller `BotController` in `bot-controller.ts` now awaits it.
- `src/main/fork-bots/fork-memory-sharing.ts`: `startBotWithNoSharing` is async. It writes `{mode:'none', bots:[], projects:[]}` and calls `await store.flush()`; it no longer calls `notifyForkBotsChanged()`.
- `src/main/runtime/rpc/methods/bots-create.ts`: rejects `fromShare && fromOffer` together. The post-create `startBotWithNoSharing` call is gone (it moved into record prep); the method calls `notifyForkBotsChanged()` instead.
- CLI: `src/cli/bots/bot-create.ts` sends `agent: BOT_OFFER_AGENT` and rejects others locally. `src/cli/specs/bot.ts` changes the usage to `[--agent claude]`. `src/cli/discovery/command-scoped-flag-help.ts` adds a `'bot create'` entry with flag help for `--name` and `--agent`.
- Shared view: `src/shared/bots/bot-create-offer-view.ts`. `botCreateOfferAgent(proposal, check, agentName, say)` drops the `proposer` argument and the `requested` field, and always returns a value. Copy changes: removes `runsOnLike`, changes `agentUnavailable`, adds `agentIncompatible`.
- Desktop renderer: `NativeChatBotCreateOfferCard.tsx` always checks `BOT_OFFER_AGENT` availability and creates with `agent.agent` only when `create === 'ready'`. `NewBotDialog.tsx` and `BotRunsOnPicker.tsx` lose `initialAgent` and `agentAskedBy`. `useNewBotAgentMenu(hostId, open, offer)` in `use-bot-agent-choices.ts` filters choices to Claude for offers. `bot-create-hosts.ts` is also touched. i18n keys: `components.native-chat.botCreateOffer.claudeUnavailable` and `.agentIncompatible`; `runsOnLike` is removed (`src/renderer/src/i18n/locales/en.json`, `en-runtime-required.json`).
- Mobile: `mobile/src/bots/new-bot-host-reads.ts` adds `canRunBotOffer(answer)` and `newBotFormAgents(picked, seed, answer)`; offers resolve to `{agent:'claude', choices:[claude] | [] | null}`. Changes also land in `MobileNewBotSheet.tsx`, `MobileNewBotPickers.tsx`, `MobileBotCreateOfferCard.tsx`, `mobile-bot-card-copy.ts` and `mobile-bot-card-host.ts`. Mobile i18n removes a key in all 11 locales and updates `en.json` and `en-runtime-required.json`.

**Tests**: `src/main/runtime/rpc/methods/bots-create.test.ts` ("rejects an unfenceable offer before accepting it, while direct creation respects the selected agent"); `mobile/src/bots/new-bot-host-reads.test.ts`; `src/cli/bots/bot-create-offer-agent.test.ts`; `src/main/native-chat/agent-session-journal/journal-bot-create-offer-agent.test.ts`; `src/main/fork-bots/fork-memory-sharing.test.ts`; `NativeChatBotCreateOfferCard.fixture.tsx`.

Per-commit notes:

- `fa695b47d40`: adds the first offer guard in a synchronous `newBotRecord`, rejecting offers on agents that cannot be memory-fenced, and adds `bots-create.test.ts`.
- `a0a1feb4ce0`: gives the final shape with async `prepareNewBotRecord`, flushed No bots sharing, the shared `BOT_OFFER_AGENT` constant, CLI checks, desktop UI and mobile forms.
- `5c9345c399a`: adds an explicit return type `{ agent: BotAgent; choices: readonly BotAgent[] | null }` to mobile `newBotFormAgents`, a type-only fix.
- `223b48c0bf4`: makes the merged RPC test call `bots.createOffer` with an authenticated bot caller via `setForkCaller`, and gives its store fixture `listConversations`.

**Commits**: `fa695b47d40` adds the first offer guard in a synchronous `newBotRecord` and adds `bots-create.test.ts`. `a0a1feb4ce0` gives the final shape: async prep with flush, the shared constant, CLI, UI and mobile. `5c9345c399a` adds an explicit return type `{ agent: BotAgent; choices: readonly BotAgent[] | null }` to `newBotFormAgents` (a type fix only). `223b48c0bf4` makes the RPC test call `bots.createOffer` with an authenticated bot context (`setForkCaller` with `LOCAL_CLI_RPC_CALLER`). Feature 3 made the handler require one, so the test fixture's store gained `listConversations`.

**Removals / upstream behaviour altered**: The offer's `--agent` no longer accepts any agent. Previously the card fell back to the proposer's agent ("Runs on X, like Bot"); that copy and the fallback are removed. Neither is stock Orca behaviour; stock has no offers' memory sharing.

**Gotchas**: `prepareNewBotRecord` is async and writes fork-store state before the bot exists. Replay it before any code that treats a bot record as discoverable. The `botCreateOfferWithAgent` key means older clients do not render new cards. The fallback text tells the owner to update.

## Feature 2: `bots.createOffer` bound to the caller's own chat, and fork-gated

**What**: A bot can only propose from its own chat. The fork caller must be `kind:'bot'`, not an agent the bot started. Its `botId` must equal `botOfSession(callerSessionId).id`, and the caller session and `callerSessionId` must share a chat lineage. If Willy's chat is tainted, the offer is refused. `bots.createOffer` is now a fork-gated method, so the CLI must carry the chat's token.

**Why**: Reason not recorded beyond the test names "keeps tainted, outside, unverified and mismatched callers away from the creation card" and "shows the same proposal card as Foreman and keeps actual bot creation with the owner".

**How**: `src/main/runtime/rpc/methods/bots-create-offer.ts` uses `forkCallerOf(context)` and `createChatOrcaSessionIdResolver()`. It throws "Run this from a bot's chat." on mismatch, and checks `isAssistantBot(bot.id) && assistantChatTainted(caller.sessionId)`. `src/shared/fork-bots/fork-gated-methods.ts` adds `'bots.createOffer'` to `FORK_GATED_RPC_METHODS`. In `assistant-ask-store.ts`, waiting asks with `method === 'bots.createOffer'` are marked `stale` (`waitingAsks`) and cannot be claimed (`claimAsk`). A legacy create-offer ask can never replay, because the card is the only approval path.

**Tests**: `assistant-owner-chat-continuity.test.ts` ("publishes one creation card through RPC…", "keeps tainted, outside, unverified and mismatched callers…", "expires a legacy create-offer ask…"); `bots-create.test.ts`.

Per-commit notes:

- `17c643c361f`: binds `bots.createOffer` to the caller's own chat lineage and adds it to `FORK_GATED_RPC_METHODS`, alongside the first owner-turn admission.
- `b9c8f803322`: updates the owner-chat continuity test to read the offer card from `botCreateOfferWithAgent` and to expect `agent: 'claude'` on it.

**Commits**: `17c643c361f` (caller binding, gating), `886b3fad459` (taint refusal), `69bb0a50cd0` (ask-store expiry), `b9c8f803322` (continuity test reads the card from `botCreateOfferWithAgent` and expects `agent: 'claude'`), `223b48c0bf4` (RPC test fixture).

**Removals / upstream behaviour altered**: Before this area, any caller that could name a bot chat's `callerSessionId` could post a card. That is now refused.

**Gotchas**: Any test or tool calling `BOT_CREATE_OFFER_METHOD.handler` directly must set a fork caller on the context.

## Feature 3: Owner-turn admission in the RPC guard pipeline

**What**: For a candidate call from Willy, the RPC guard reads the running turn and decides `owner-turn`, `shared-route` or `approval-only` before the role fences run. Admission can be asynchronous (a journal read), so `guardedRpcCallContext` may now return a Promise.

**Why**: The rules text in `assistant-rules.ts` says that in a verified owner turn Willy "can use Orca's project, workspace, agent and scheduling commands under the same access rules as other bots". The `assistant-not-coding.ts` header: "Unverified assistant calls and background turns keep the assistant's workspace and start limits." The `resolveAssistantOwnerTurn` comment: "Only a live bot chat responding to a person the host recognized as the owner gets parity."

**How**:

- `src/main/fork-assistant/assistant-owner-turn.ts` (new). It exports `assistantOwnerTurn`, `ownerTurnRoute`, `assistantOwnerUsesSharedRoute`, `assistantOwnerNeedsApproval` and `resolveAssistantOwnerTurn`, with constants `BOT_ROUTES`, `PROJECT_APPROVAL_ROUTES` and `BOT_CONFIG_FIELDS`. See the trust model above.
- `src/main/fork-assistant/assistant-explicit-approval.ts` (new): `HUMAN_BOT_ACTIONS`, `humanBotUpdate`, `requiresExplicitBotApproval`.
- `src/main/runtime/rpc/rpc-call-context.ts` (`guardedRpcCallContext`). Final order: look-around, team, fork caller, own-settings and acts-as guards. Then `candidate` = Willy bot caller and (`ownerTurnRoute(method)` or `checksAssistantCodingRole(method, params, botId)`). Non-candidates run `assertAssistantSettingsCaller` early. Next come `assertNotFromOutsideChat` and `noteAssistantOutsideRead(request, context)`; then, for candidates, `resolveAssistantOwnerTurn` is awaited. `finishAssistantGuards` runs last: the settings guard for candidates, then `assertAssistantNotCoding`, `assertMayReadAssistant`, `assertMayTypeIntoAssistantChat` and `assertNotTypingIntoWorker`.
- `src/main/runtime/rpc/dispatcher.ts`: both the streaming and unary paths await a Promise context. The streaming path throws "This action needs approval in the Orca window." when `assistantOwnerNeedsApproval(context)`; the unary path relies on `holdForOwner`.
- `src/main/fork-assistant/assistant-not-coding.ts`: new exported `checksAssistantCodingRole(method, params, assistantId)` and an extracted `typesIntoAnother`. `assertAssistantNotCoding` returns early on `assistantOwnerTurn` or `assistantOwnerNeedsApproval`. The old unconditional refusal of `bots.takeOver` with `botId === assistant` is removed. `ASSISTANT_NOT_CODING` text changes.
- `src/main/fork-assistant/assistant-ask-hold.ts` (`holdForOwner`): returns `null` for `shared-route`. Computes `explicit = assistantOwnerNeedsApproval || requiresExplicitBotApproval`. An explicit call with no ask-first rule throws; otherwise `explicit` bypasses `rule.applies` and Always Allow. Outside-read tainting moved out of here into `noteAssistantOutsideRead`, which runs on every guarded call.
- `src/main/fork-assistant/assistant-settings-guard.ts`: `assertAssistantSettingsCaller` returns early for `shared-route` or `approval-only`.
- `src/main/fork-assistant/assistant-worker-fence.ts` (`assistantStarting`): `null` in an owner turn. If a task workspace is set, it returns that id; otherwise the home.
- `src/main/fork-assistant/ask-first-commands.ts`: `bots.takeOver` is removed and then re-added (net: still an ask-first `bot` command). `command-classification.ts`: `takeOver` is added to and then removed from `FREE_COMMANDS.bots` (net: unchanged).
- `assistant-always-allow.ts`: `NEVER` gains `agentSession.respondToApproval`. `tainted` becomes the exported `assistantChatTainted`, keyed by the canonical chat id. It also reads a raw-id entry written by a prior build, and is fail-closed with no store.
- `assistant-owner-call.ts`: `ownerCall` caches one dispatcher per runtime (`WeakMap<OrcaRuntimeService, Promise<RpcDispatcher>>`) and drops it on load failure.
- `src/main/runtime/rpc/orchestration/orchestration-dispatch-routing.ts`: before routing `orchestration.workerStart` with `on` to a paired host, it calls `assertForkWorkerStartFenceable(..., {remote:true, mode:'terminal'})`. Restricted memory stays protected when owner turns can reach remote starts.
- `src/main/fork-bots/fork-chat-running-turn.ts`: `readRunningTurn` is split, with `readHostedRunningTurn(host, sessionId)` extracted. It now imports `requireStructuredHost` from `../bots/bot-structured-host`.
- `src/main/runtime/rpc/methods/bots.ts` (`updateBot`): uses `humanBotUpdate` for the `ownerOnly` check.
- Rules text: `assistant-rules.ts` (`assistantRulesSection`) is rewritten. `bot-preamble.ts` `botRulesBlock(agent, botId)` appends the assistant section, so a running Willy chat's rules update carries it (callers in `bot-session-instructions.ts` and `bot-turn-rules-update.ts` pass `botId`).

**Tests**: `src/main/fork-assistant/assistant-owner-chat-rpc.test.ts` (16 cases, listed in the trust model and below), with fixtures `assistant-owner-chat-rpc.test-fixture.ts` and `assistant-owner-chat-host.test-fixture.ts`; `assistant-not-coding.test.ts`.

Per-commit notes:

- `1b366b313c7`: adds the `approval-only` grant, explicit human-only bot approvals, task workspaces, lineage-keyed taint, and moves outside-read tainting into `noteAssistantOutsideRead`.
- `886b3fad459`: binds owner admission to isolated provider inputs through `assistant-owner-input.ts`, refuses offers from tainted chats, and moves the streaming approval check into the dispatcher.

**Commits**: `17c643c361f` is the first version: the admission came from `typedInOrcaByOwner` on the running turn. `1b366b313c7` added `approval-only`, explicit approval, task workspaces, taint keyed by lineage, and moved outside-read tainting. `886b3fad459` bound admission to isolated provider inputs (Feature 4) and moved the streaming approval check into the dispatcher.

**Removals / upstream behaviour altered**: Upstream `RpcDispatcher` called a synchronous context builder. The fork's `guardedRpcCallContext` (fork-foundation area) now returns `RpcContext | Promise<RpcContext>`, and both dispatcher call sites await it. The earlier fork rule "Handing the assistant a workspace is refused whoever asks" is removed.

**Gotchas**: `ownerAdmission` is keyed on the `ForkCaller` object, so the guard and the handler must share the same caller instance (`setForkCaller` on the context). The guard order is load-bearing: `noteAssistantOutsideRead` must run before admission so the same call's read taints it. `dispatcher.ts` and `rpc-call-context.ts` are upstream conflict hot spots.

## Feature 4: Owner permissions bound to isolated provider inputs

**What**: Willy's chat in a local Claude, Antigravity or Windows Codex session gets a fresh provider process for each owner input. Before an owner-typed (or handed-over) input is delivered to a ready child that was not started for it, the child is retired with reason `input-isolation`. The new acquisition mints a provider credential sealed to its fence and spawn token, and the earlier credential is revoked. Admission (Feature 3) holds only while that exact process is live and was started for that exact input.

**Why**: The `fork-caller-tokens.ts` header: "An isolated assistant acquisition gets its own secret, so an earlier process cannot act for a later input." `noteAssistantProviderInput`: "A different input takes away any elevated scope before that input goes to the provider." `rememberReceiptedOwnerInput`: "Send receipts commit with their journal write; the current body must still match that send."

**How**:

- `src/main/fork-assistant/assistant-owner-input.ts` (new): `AssistantHandover`, `assistantProviderInputHooks(store)` (supplies `observesProviderInput`, `prepareProviderInput` and `recordProviderInput`), `noteAssistantSend`, `usesAssistantProviderCredentials`, `isolatesAssistantAcpLaunch`, `bindAssistantProviderLaunch`, `assistantInputNeedsNewProvider`, `noteAssistantProviderInput`, `assistantProviderInput` and `assistantProviderInputCurrent`. State is held in `BoundedMap`s inside WeakMaps keyed by the store: sends max 1024, inputs max 256.
- `fork-caller-tokens.ts`: `ForkCallerGrant.launchFence?`, `PROVIDER_TOKEN_PREFIX = 'orca-provider.'`, the `providerLaunches` map `{fence, spawnToken, spawned}`, and `replacedLegacyTokens`. New methods: `isProviderCredential`, `bindProviderLaunch(sessionId, fence, spawnToken, awaitsSpawn)`, `confirmProviderSpawn`, `provesProviderLaunch` (requires `spawned`) and `hasProviderLaunch`. `revokeSession` and bot revocation clear `providerLaunches`.
- `fork-caller.ts`: `ForkCaller` bot variant is `{kind:'bot'} & ForkCallerGrant`. `resolveForkCaller` throws `FORK_CALLER_TOKEN_REQUIRED` when a local-CLI caller presents an unresolvable provider credential, on any method.
- Launch hook: `src/main/runtime/agent-session/launch/structured-agent-launch-composition.ts` (`composeStructuredLaunch`) calls `bindAssistantProviderLaunch(record, spawnToken)` after `admittedRecord`. `claude-structured-launch-resolution.ts` sets `appBoundGrants` when `usesAssistantProviderCredentials(record)`, so the token dies with the app run.
- Delivery hooks: `structured-agent-session-host-delivery.ts` spreads `assistantProviderInputHooks(deps.store)` into the delivery-loop deps. `structured-agent-session-delivery-loop-deps.ts` adds optional `observesProviderInput`, `recordProviderInput` and `prepareProviderInput`. `createFreshInputAdmission` in `structured-agent-session-fresh-input-admission.ts` gains a `readInput` parameter. When observed, it reads the input, calls `prepareProviderInput`, validates, clears the record (`body === undefined`), enqueues, and records the body only if `admission.kind === 'sent'`. `structured-agent-session-input-handover.ts` passes it through.
- Retirement: `structured-agent-session-outgrown-retirement.ts` supplies `requiresInputIsolation` (async, through `assistantInputNeedsNewProvider`) and `confirmIdle` (`deps.adapter.confirmIdle`). `retireOutgrownStructuredAgentSessionChild` in `structured-agent-session-outgrown-child.ts` gives `input-isolation` the highest priority after `signed-out`. It stops the child only if there is no open work or owed wake-up, `confirmIdle` returns `'idle'`, and the child, journal cursors and operational revision are unchanged at stop time. Otherwise it leaves the old process alone and no input record is made.
- Owner receipts: `structured-agent-session-send-compatibility.ts` sets `assistantOwnerSend: true` for an owner caller (no plugin) sending into Willy's own chat; `body.typedBy` is now always set from `typedByOf`. `sendStructuredAgentSessionTurn` (`structured-agent-session-host-mutations.ts`) and `sendPlan` accept `assistantOwnerSend`, and `submissionOrDraftReceipt` stamps `ownerInputFingerprint` on the receipt.
- Hand-over: `bots.takeOver` (`bots-take-over.ts`) for Willy on a local workspace (no `environment`) calls `localAssistantHandover`. It requires `isHandedToAssistant`: a workspace lineage edge from the bot's folder workspace to the worktree instance. Otherwise it fails with "Move the workspace under this bot in Orca before handing it over." The sender carries `assistantWorkspace` only when `takeOver.goal` is set. `bot-chat-session.ts` then calls `noteAssistantSend(..., from.assistantWorkspace)`. `BotChatSender` uses `BotHandoverSender` from `assistant-task-workspace.ts`. `startBotSession` in take-over gets `yours: true`.
- Task workspaces: `src/main/fork-assistant/assistant-task-workspace.ts` (new): `isHandedToAssistant`, `setAssistantTaskWorkspace`, `assistantTaskWorkspace` (rechecks `stillAuthorized` and taint) and `assignedAssistantWorkspace`. An agent caller (a worker Willy started) gets its workspace from a live Dispatch: same session, local host scope, matching worktree, active dispatch for the same Orca session and process incarnation, and not revoked. `folder-worktree-placement.ts` (`resolveExistingWorkerWorkspace`) resolves the scoped workspace on the local host. For a hand-over it requires the same `instanceId` and a still-valid lineage edge, else it throws `ASSISTANT_WORKER_HOME_ONLY`.
- `bot-typed-in-orca.ts`: `typedInOrcaByPerson` and `typedInOrcaByOwner` accept `Pick<AgentJournalRenderItem, 'body' | 'itemId'>`.

**Tests**: `assistant-owner-chat-continuity.test.ts` ("uses verified desktop and phone messages in the same Home Chat and rejects the previous bearer", "hands a queued marked-phone message to a newly acquired provider…", "refuses an approval-only operation on a streaming route…"); `assistant-owner-chat-rpc.test.ts` ("replays one owner-approved takeover…", "uses the live Dispatch and the real worker caller token for helpers…"); `src/main/fork-bots/fork-caller.test.ts` ("refuses retired assistant credentials on ordinary local CLI methods and preserves other callers").

**Commits**: `1b366b313c7` first used the provisional `noteInitialAssistantSend` and `noteInitialBotHandover` (first message of a never-started chat only). `886b3fad459` replaced them with `assistant-owner-input.ts`, so every owner input re-isolates. `69bb0a50cd0` made receipts carry `ownerInputFingerprint`, made `requiresInputIsolation` async with an idle check, and added `prepareProviderInput`.

**Removals / upstream behaviour altered**: Upstream delivery admission (`createFreshInputAdmission`) and outgrown retirement are modified. A new retirement reason, `input-isolation`, replaces a live provider process for a Willy owner input where stock Orca would reuse it. The upstream receipt schema gains the optional field `ownerInputFingerprint` on the `journal-row` and `queued-draft` variants. The schema is strict, so older builds reading these receipts would reject them. Not verified whether any older reader exists.

**Gotchas**: The delivery and retirement files are upstream hot spots. Every hook is optional, so a dropped hook fails closed (no admission) rather than open. Isolation applies only to local, non-WSL sessions of the listed providers. Willy on other providers or hosts never gets an owner turn and keeps the pre-area fences.

## Feature 5: Owner turns on native Antigravity (ACP)

**What**: The same provider binding works for Willy on Antigravity through ACP. An isolated launch drops the host tool relays and sets `appBoundGrants`. The credential counts as proven only after Orca confirms that the spawned process received exactly the minted token. An Antigravity `fetch` tool call taints the chat.

**Why**: The comment on `isolatesAssistantProvider`: "ACP also has to confirm an actual Antigravity spawn." On `confirmSpawn`: "Reattaching keeps the former process's environment; a shared tool process strips it."

**How**:

- `acp-structured-launch-resolution.ts` (`acpStructuredLaunchPart`): computes `isolated = !spec.sharedToolProcess && isolatesAssistantAcpLaunch(record)`. When isolated, relays are `false` and `appBoundGrants` is `true`.
- `bindAssistantProviderLaunch` passes `awaitsSpawn = record.provider === 'antigravity'`, so `spawned` starts `false`.
- `acp-structured-relay-launch.ts` (`relayAcpStructuredLaunch`) returns `confirmSpawn(connection, spawnToken)`. It calls `forkCallerTokens.confirmProviderSpawn(sessionId, acquire.fence, spawnToken, processLaunch.env[FORK_CALLER_TOKEN_ENV])` only for an Antigravity launch with `appBoundGrants`, no shared tool process, not relayed and `!connection.kept`. `acp-structured-acquire.ts` calls it after `identity.read(pid)`.
- `acp-session-event-routing.ts` (`reportAcpReadySessionUpdate`): a `tool_call` of kind `fetch`, or a completed `tool_call_update` of kind `fetch`, on a session with `hasProviderLaunch` calls `taintChat`.
- Provider handle chain: `appendAgentSessionProviderHandleLink` in `src/shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle.ts` collapses consecutive identical `resumed` links to keep the latest fence proof. It throws `agent_session_provider_handle_invalid` on a duplicate `linkId`. The per-input re-acquisition would otherwise grow the chain on every resume.
- Test rig: `structured-agent-session-queued-message-rig.test-fixture.ts` is updated.

**Tests**: `src/main/fork-assistant/assistant-antigravity-owner-chat.test.ts` ("resumes the actual Antigravity adapter for queued owner turns and revokes the prior tool credential", "recovers an owner-authenticated Antigravity draft from disk and hands it over once"); `agent-session-provider-handle.test.ts` ("retains the latest proof during repeated identical resumes…").

Per-commit notes:

- `69bb0a50cd0`: verifies owner turns on native Antigravity by confirming the spawned process's token, adds receipt fingerprints, async idle-checked isolation retirement, and ask-store expiry for legacy offers.

**Commits**: `69bb0a50cd0`.

**Removals / upstream behaviour altered**: Upstream ACP launch, acquire and event routing are modified as above. The upstream provider-handle append now de-duplicates resumed links.

**Gotchas**: A reattached or relayed ACP process is never confirmed, so it never proves a launch. That is intentional: its environment predates the mint.

## Coverage

9 of 9 commits referenced (checked by script against the Appendix A rows for this section; each described in a prose clause per `check-prose-coverage.py`): `fa695b47d40`, `17c643c361f`, `a0a1feb4ce0`, `5c9345c399a`, `1b366b313c7`, `886b3fad459`, `69bb0a50cd0`, `b9c8f803322`, `223b48c0bf4`.

## Unverified

- The full `ASK_FIRST_COMMANDS` rule for `bots.takeOver`: not read.
- Whether any older reader of `commandReceiptResultSchema` (a strict object) exists that would reject the new `ownerInputFingerprint` field.
- The detailed renderer changes in `NewBotDialog.tsx`, `BotRunsOnPicker.tsx` and `bot-create-hosts.ts`, and the mobile sheet and picker diffs. They are summarised from the stat and the props removed in the card, not line-read.
- Why each change was made, beyond code comments and test names: none of these commits has a PR or a commit body.
