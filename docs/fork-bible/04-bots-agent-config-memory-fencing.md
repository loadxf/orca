# 04. Bots: agent config, memory sharing and fencing

Area summary. This area makes a bot's settings follow the agents its chats start, and walls bots off from each other. It adds five owner-only bot settings kept in the fork store (`orca-fork.json`, not the bot's home, which the bot can write): agent rules, per-skill switches, plugin switches (Claude per plugin, Codex all-or-nothing), memory sharing (all / chosen / same project / none) and "Share with the agents it starts". A durable lookup (`fork-session-bot.ts`) answers "which bot does this session work for, and is it the bot's own chat or its agent", and every rule below hangs off it. Reads of another bot's memory and chats go through one sharing function; writes go only to a bot's own memory; Claude sessions working for a bot launch with a `permissions.deny` file fence (refreshed live each message); a bot with restricted sharing may start only fenceable agents (Claude Code chats on this computer) and its own chats stay on Claude Code. It also adds "Continue with another model" (a chat continues in a new record on another provider) and "Show beside chat" for an agent's chat. Roughly half the commits are hardening fixes, listed per feature with a one-line rule each.

Upstream hook points touched (conflict hot spots): `workspace-process-listing.ts` (bots wiring), `bot-structured-session-wiring.ts`, `claude-bot-session-options.ts`, `claude-structured-message-options.ts`, `codex-structured-launch-resolution.ts`, `bot-skill-projects.ts`, `worker-start-method.ts`, `deliver-worker-dispatch-preamble.ts`, `agent-launch.ts` / `agent-launch-surfaces.ts`, `files.ts`, `terminal-lifecycle-methods.ts`, `structured-agent-session-create-handler.ts`, `folder-worktree-placement.ts`, `local-worker-start.ts`, `dispatcher.ts`, `journal-storage-schema.ts`, `took-over-notice.ts`, the bots RPC methods (`bots.ts`, `bots-memory.ts`, `bots-tidy-up.ts`, `bots-chats.ts`, `bots-chat-tree.ts`, `bots-create.ts`) and several structured-session read methods.

Prerequisites from other areas: the fork store (`src/main/fork-store/fork-store.ts`, `getActiveForkStore`, `store.read/write/list/delete`), caller tokens and `forkCallerOf` (`fork-caller.ts`, kinds `owner` / `bot` / `unknown`, `bot` carries `botId`, `sessionId`, `agent`), `assertForkOwner` (`fork-owner-only.ts`), `notifyForkBotsChanged`, the gated-method list `src/shared/fork-bots/fork-gated-methods.ts`, `bots.fork.settings` (`fork-bots-settings.ts`), project hierarchy (`readAssignedBots`, `readBotProjectIds`), the assistant marks (`isAssistantBot`), chat grants (`fork-session-grants.ts`) and chat seed/earlier (`fork-chat-seed-turn.ts`, `fork-chat-earlier.ts`). Rpc params live in `src/shared/fork-bots/fork-bots-settings-params.ts`; every new method also needs its entry in the generated `src/shared/rpc-contract/rpc-params-catalog.generated.ts`. UI strings live in `src/renderer/src/i18n/fork-en.json`.

Settings shape. `ForkBotsSettings` (`src/shared/fork-bots/fork-bots-settings-types.ts`) gains `botAgentRules: Record<botId,string>`, `botSkillsOff: Record<botId, ForkSkillOff[]>` (`{repoId, skill}`), `botClaudePlugins: Record<botId, Record<pluginId,boolean>>`, `botCodexPluginsOff: string[]`, `botMemorySharing: Record<botId, ForkMemorySharing>`, `botMemoryAgentsOff: string[]`; `readForkBotsSettings` in `src/main/fork-bots/fork-bots-settings.ts` fills each from the `readAll*` helpers below.

Fork-store kinds added: `bot-agent-rules`, `bot-skills-off`, `bot-claude-plugins`, `bot-codex-plugins-off`, `bot-memory-sharing`, `bot-memory-agents-off`, `chat-continued-from`, `chat-continuation-seed`.

---

## 1. Session-to-bot lookup and agent rules [B33]

**What**: A bot's settings gain "Agents it starts" > Agent rules (max 8000 chars). Every turn of an agent that a bot's chat started (any depth of worker-of-worker) carries a "## Rules from <bot>" note. A terminal worker gets the note once, appended to its dispatch brief. Only the owner can set the rules.

**Why**: Commit 8a306f86c65: Orca's per-turn context reaches only chats in the bot's home, so the bot of an agent must be found from the orchestration record of the chat that started its worker run, durable across restarts. Rules are kept in the fork store, not the bot's home, because the bot writes its home (plan 5.3, decision 28 per code comment).

**How**:

- `src/main/fork-bots/fork-session-bot.ts`: `createForkSessionBotResolver(deps)` returns `(sessionId) => {botId, agent} | null`. Own chat = the record's `location.workspaceId` is a bot's `folderWorkspaceId` (`createBotLookupIndex().byHome`). Agent = walk `dispatch_contexts` (`SELECT creator_orca_session_id ... WHERE assignee_orca_session_id = ? ORDER BY rowid DESC LIMIT 1`) up to `MAX_CREATOR_HOPS = 8`, canonicalising each id with `createChatOrcaSessionIdResolver`. Also follows `readChatContinuedFrom` (feature 11) up to `MAX_CHAT_RECORDS`, throwing `fork_chat_chain_unreadable` past it. A worker running in its bot's own home is still `agent: true`. Results cached in a `BoundedMap` (2000). `installForkSessionBots(deps)` stores the active resolver; `forkBotOfSession(id)` adds `name`; `forkSessionBotsInstalled()`, `forkBotHomeChat(botId)`.
- `src/main/fork-bots/fork-bot-agent-rules.ts`: `readBotAgentRules`, `readAllBotAgentRules`, `setBotAgentRules` (owner-only, empty text deletes, `bot_agent_rules_too_long`, `BOT_NOT_FOUND`), `botAgentRulesNote(name, rules)`. `MAX_BOT_AGENT_RULES_LENGTH = 8000` in settings types.
- `src/main/fork-bots/fork-agent-settings-wiring.ts`: `withForkAgentSettings(wiring, deps)` wraps upstream's bots structured-session wiring. It wraps `turnContext.plan` and `launchUpdate` so `withTurnNote(plan, forkAgentRulesFor(sessionId))` (from `fork-project-turn-context.ts`, refactored here to export `withTurnNote`) is appended; failures warn and pass the plan through. It calls `installForkSessionBots(deps)` and `installForkFenceHost`. `withForkTerminalAgentRules(preamble, db, dispatchId)` appends the note using `db.getDispatchContextById(dispatchId).creator_orca_session_id`.
- Hook points: `src/main/runtime/workspaces/process-listing/workspace-process-listing.ts` wraps `this.botStructuredSessionHostDeps(...)` in `withForkAgentSettings(...)`. `deliver-worker-dispatch-preamble.ts` sends `body: withForkTerminalAgentRules(preamble, args.db, args.dispatchId)`.
- RPC: `bots.fork.setBotAgentRules` in `src/main/runtime/rpc/methods/fork-bots-settings-methods.ts`, gated in `fork-gated-methods.ts`.
- UI: `ForkBotAgentSettings.tsx` (new "Agents it starts" group, mounted from `BotSettingsRoot.tsx`), with `ForkSavedTextEditor.tsx` extracted from `ForkProjectInstructions.tsx` (shared save/cancel textarea).

**Tests**: `src/main/fork-bots/fork-session-bot.test.ts`, `src/main/fork-bots/fork-project-settings-owner-only.test.ts`.

**Commits**: 8a306f86c65.

**Removals / upstream behaviour altered**: None (additive wrapping of the turn context and terminal preamble).

**Gotchas**: The resolver must be installed before any launch asks it; `withForkAgentSettings` installs it. A db that cannot open must throw through the lookup (see 3e63590fb56), never read as "no bot". Hop and chain limits are deliberate: past them the answer is "unreadable", not "no bot".

---

## 2. Per-skill switches and agent skills [B34, B35]

**What**: A bot's settings list the skills of each project it links for skills, with a switch each. A skill switched off is left out of the bot's linked-skills folder and lists; open chats reload. The bot's own skills (in its home) have no switch. Agents a bot's chat starts launch with the bot's skill set: its own skills plus switched-on linked-project skills, in a per-bot folder outside its home.

**Why**: Commits 2203e7f754e and b7ebc855c83: Orca links a bot's projects for skills one project at a time; the owner wants per-skill control, and agents should take on their bot's skills (plan 5.4).

**How**:

- `src/main/fork-bots/fork-bot-skill-switches.ts`: kind `bot-skills-off` holding `{off: ForkSkillOff[]}`; `readBotSkillsOff`, `readAllBotSkillsOff`, `setBotSkill` (owner-only), `forkBotSkillOn(botId)` returns a predicate.
- Hook: `src/main/bots/bot-skill-projects.ts` calls `forkBotSkillOn(botId)` to filter skills when linking; exports `botLinkedSkillsFolder`, `linkedSkillProjects` (used for agents). `bot-structured-session-wiring.ts` small change to pass through.
- `src/main/fork-bots/fork-agent-skills.ts`: `botAgentSkillsFolder(botId)` = `<profile userData>/bot-agent-skills/<basename of botLinkedSkillsFolder>`; `forkAgentLinkedSkills(bot, repos)` merges `readBotOwnSkills(home)` as a project named "`<bot>'s own skills`" ahead of linked projects.
- In `withForkAgentSettings`, `resolveSessionLinkedSkills` and `prepareSessionLinkedSkills` are wrapped: if the session is an agent of a bot, return `forkAgentLinkedSkills`, else the upstream reader; failures return `NO_LINKED_SKILLS`.
- RPC `bots.fork.setBotSkill`; UI `ForkBotSkillSwitches.tsx`.

**Tests**: covered through `fork-project-settings-owner-only.test.ts` (owner gate). No dedicated test found.

**Commits**: 2203e7f754e, b7ebc855c83.

**Removals / upstream behaviour altered**: Upstream linked every skill of a linked project; now switched-off skills are excluded.

**Gotchas**: `bot-skill-projects.ts` is upstream code; keep the filter call minimal.

---

## 3. Plugin switches: Claude per plugin, Codex all-or-nothing; agents inherit [B36, B37, B38]

**What**: A Claude-powered bot's settings list installed Claude Code plugins, each following the account's choice until the owner sets one for the bot. A Codex-powered bot gets one "plugins on/off" switch. Both apply to the bot's chats and to agents its chats start.

**Why**: e94099c2973: the session-level `enabledPlugins` setting outranks the account-wide choice; plan trial 1 confirmed a plugin switched off this way runs none of its hooks or MCP servers. 026e8d88e56: Codex 0.172.0 only supports all plugins on/off per thread (`features.plugins`, which Orca's Look around already uses). 5a7ca4f48af: agents take the same switches.

**How**:

- `src/main/fork-bots/fork-bot-plugins.ts`: kinds `bot-claude-plugins` (map pluginId -> bool) and `bot-codex-plugins-off`. `listClaudePlugins(configDir)` reads `<claude config>/plugins/installed_plugins.json` and `settings.json` `enabledPlugins`. `withForkClaudePlugins(sessionId, options)` lays the bot's choices over `options.settings.enabledPlugins`. `forkClaudePluginsKey` hashes the overlay for relay keep-notes. `withForkCodexPlugins(sessionId, threadConfig)` sets `'features.plugins': false`. Bot found by `forkBotOfSession` (own chat or agent).
- Hooks: `claude-bot-session-options.ts` wraps options as `withForkClaudeFence(sessionId, withForkClaudePlugins(sessionId, options))`. `codex-structured-launch-resolution.ts` spreads `withForkCodexAgentLaunch(record.sessionId, threadConfig)` (which calls `withForkCodexPlugins`, see feature 6).
- RPC (`src/main/runtime/rpc/methods/fork-bots-plugin-methods.ts`, registered via `fork-bots-methods.ts`): `bots.fork.claudePlugins`, `bots.fork.setBotClaudePlugin`, `bots.fork.setBotCodexPlugins`; set methods gated.
- UI: `ForkBotPlugins.tsx` (section only for Claude or Codex bots).

**Tests**: `src/main/claude/relay/claude-kept-plugins.test.ts` (keep key).

**Commits**: e94099c2973, 0d38abac485 (fix: only ENOENT means "no plugins"; any other read failure of a plugin file is logged, not silently empty), 026e8d88e56, 5a7ca4f48af.

Per-commit notes:

- `0d38abac485`: the plugin-file reader in `fork-bot-plugins.ts` now treats only an `ENOENT` error as "no plugins"; any other read failure is logged with `console.warn('[fork-bots] a Claude Code plugin file could not be read', path, error)` instead of silently reading as an empty list.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Order in `claude-bot-session-options.ts` matters: plugins first, fence last (fence records the final `permissions` object).

### 3a. Kept Claude relay agents restart when the bot's plugin switches change

**What**: A Claude agent that the relay daemon keeps running in the background (so a chat can reattach to it after the app restarts or the view closes) is no longer reused when its bot's plugin switches changed since it launched. On reattach, if the launch's `enabledPlugins` overlay differs from the one the kept agent started with, a fresh agent is owed instead of reattaching to the old one, so a plugin the owner just switched off cannot keep running its hooks and MCP servers in a kept agent.

**Why**: From the commit message: "The relay keep note records a key of the launch's enabledPlugins overlay; a reattach whose key differs owes a fresh agent instead of reusing one started with other plugins." Without it, the switches in feature 3 took effect only for agents launched after the change.

**How**:

- `src/main/fork-bots/fork-bot-plugins.ts`: new `forkClaudePluginsKey(options)`. It takes `options.settings` only when it is an object (a settings path string gives no overlay), reads its `enabledPlugins` through the file's `booleans` helper, sorts the entries by plugin id, and returns the first 16 hex characters of a SHA-256 over `JSON.stringify(entries)`. No entries returns the literal `'none'`. Sorting makes the key independent of insertion order.
- `src/main/claude/relay/claude-relay-kept-mode.ts`: adds the note word `PLUGINS_NOTE = 'plugins='` beside the existing `own-settings`, `tools=` and `fence=` words. `claudeRelayKeepFor(args, toolsKey?, fenceKey?, pluginsKey?)` gains the fourth parameter and appends `plugins=<key>` to the keep spec's space-separated `note`. New `claudeKeptPluginsOutgrown(child, currentKey)`: finds the `plugins=` word in the kept child's note; if there is none (a note written before this change) the agent is outgrown only when the current key is not `'none'`; otherwise it is outgrown when the stored key differs. `claudeKeptLaunchOutgrown(child, launch, appBound?)` now accepts `launch.settings` as well as `launch.mcpServers`, computes `forkClaudePluginsKey(launch)`, and ORs `claudeKeptPluginsOutgrown` into `owed` next to `appBound` and `claudeKeptToolsOutgrown`.
- `src/main/claude/child-process/claude-agent-sdk-process-spawn.ts` (`createClaudeCodeProcessSpawn`): at relayed launch it computes `pluginsKey = forkClaudePluginsKey(launch?.options)` after the tools and fence keys and passes it as the fourth argument of `claudeRelayKeepFor`, so the note is written when the daemon keeps the agent.
- Reattach side (unchanged call site): `src/main/claude/relay/claude-kept-agent-connection.ts` already calls `claudeKeptLaunchOutgrown(child, launch.options, appBound)`; because `launch.options` carries the bot's overlay from `withForkClaudePlugins`, it now sees the plugin key with no edit there.

**Tests**: `src/main/claude/relay/claude-kept-plugins.test.ts` (new): "keys bot enabledPlugins in the daemon relay keep note and retires kept agents after a plugin toggle", and "produces order-independent plugin keys and handles legacy notes without a plugins key".

**Commits**: `bdfd3c616fe`.

Per-commit notes:

- `bdfd3c616fe`: adds `forkClaudePluginsKey`, the `plugins=` keep-note word and `claudeKeptPluginsOutgrown`, so a reattach whose plugin overlay key differs from the kept agent's starts a fresh agent.

**Removals / upstream behaviour altered**: The keep note format of upstream's relay (`claudeRelayKeepFor`) gains a fourth word, and upstream's outgrown check (`claudeKeptLaunchOutgrown`) gains a reason to start a fresh agent. Kept agents with no bot overlay behave as before (`'none'` matches a legacy note).

**Gotchas**: Apply after feature 3 (needs `withForkClaudePlugins` and `booleans`) and after feature 7's `fence=` note word, since both edit the same `words` list and spawn call. `claude-relay-kept-mode.ts` and `claude-agent-sdk-process-spawn.ts` are upstream files; re-check the extra parameter after upstream changes the keep spec.

---

## 4. Memory writes: a bot writes only its own memory [B39]

**What**: Memory edit, forget, undo, Tidy now and Tidy-up undo ask who is calling. The owner changes any bot's memory; a bot's chat changes only its own bot's; an agent only while its bot shares memory with its agents. A bot's edit is recorded as made by that chat, with the source of its running turn.

**Why**: 79c49622864 (plan 9.3 part 1). 8cb68ca898a: an edit written unmarked was then treated as known by the turn end, so a fact saved while acting for someone else got shared. 740d59e7d9f: agents could edit memory they are fenced out of.

**How**:

- `src/main/fork-bots/fork-memory-access.ts`: `forkMemoryChanger(caller, botId, agentsOn?)` returns `{kind:'owner'}` or `{kind:'bot', sessionId}`, else throws `fork_not_your_memory`.
- `src/main/fork-bots/fork-memory-edit-source.ts`: `forkMemoryEditSource(runtime, by)` reads the running turn (`readRunningTurn` in `fork-chat-running-turn.ts`, which exports `NO_RUNNING_TURN`) and returns `botMemorySourceLabel(...)`; refuses outside a turn. `withForkMemorySource(by, source, edit)` tags lines via `tagBotMemoryChanges`.
- Hooks: `src/main/runtime/rpc/methods/bots-memory.ts` (edit/forget/undo call `forkMemoryChanger`), `bots-tidy-up.ts` (tidy now / undo). Tidy methods added to `fork-gated-methods.ts` so a tokenless agent is refused.

**Tests**: `src/main/fork-bots/fork-memory-sharing.test.ts`.

**Commits**: 79c49622864, 8cb68ca898a (fix: edit marks lines with the turn's source; refused outside a turn), 740d59e7d9f (fix: agent writes follow the agents-sharing switch).

**Removals / upstream behaviour altered**: Upstream let any caller edit any bot's memory; now refused unless owner or own bot.

**Gotchas**: None beyond the turn requirement.

---

## 5. Reads follow sharing rules [B40]

**What**: One function decides whether a caller may read a bot's memory and chats: the owner always; a bot's chat or agent when both bots' sharing settings let each other in (two-way); an unproven caller only a bot that shares with every bot and that every bot's agent may read. Raw transcript reads and search across all chat history are app-only. With no setting stored every bot shares with all, so nothing changes until the owner restricts one.

**Why**: e6c9ef55982 (plan 9.1-9.3; decision 26: a blanket setting never opens a "no bots" bot). Fixes record the leaks each closed.

**How**:

- `src/shared/fork-bots/fork-memory-sharing-types.ts`: `ForkMemorySharingMode = 'all'|'chosen'|'project'|'none'`, `ForkMemorySharing {mode, bots, projects}`, `DEFAULT_MEMORY_SHARING` (`all`).
- `src/main/fork-bots/fork-memory-sharing.ts`: `readBotMemorySharing`, `botsShareMemory(store, host, a, b)` (both `lets`), `forkMayReadBot(store, host, caller, botId)`, `assertForkMayReadBot` (throws `fork_memory_not_shared`). Assistant special cases (decision 35 / A3) are from another area but live in this function.
- `src/main/runtime/rpc/methods/fork-bots-read-access.ts`: `assertForkReadsBot`, `forkReadsBot`, `forkReadableBotIds`, `assertForkReadsChat` (resolves the chat's bot), `assertForkAppRead` (`fork_app_only_read`), `forkMemoryHistoryFor` (cuts another bot's history with `sharedMemoryHistory`).
- Call sites: `bots-memory.ts` (history), `bots-tidy-up.ts` (status), `bots-chats.ts`, `bots-chat-tree.ts`, `bots.ts` (roster chat lines), `fork-bots-methods.ts` (sidebar panes), `agent-conversation-methods.ts` (`agent read`), `structured-agent-session.ts` (history), `structured-agent-session-item.ts`, `structured-agent-session-conversation-outline.ts`, `structured-agent-session-options-read.ts`, `structured-agent-session-subscribe-method.ts`, `native-chat.ts` (`readSession` and `subscribe` app-only), `history/ai-vault.ts` (search app-only).
- CLI: `src/cli/runtime/fork-caller-token-params.ts` adds the caller token to the newly gated methods.

**Tests**: `fork-memory-sharing.test.ts`, `src/main/fork-assistant/assistant-ask-tokenless.test.ts`, `assistant-read-guard.test.ts`.

**Commits**: e6c9ef55982; e97d3321ee0 (fix: a tokenless caller never reads more than any identified bot's agent would; test expectation changed); 33bcdede323 (fix: `agentSession.item`, `conversationOutline`, `continuationContext`, `subscribe` and `nativeChat.subscribe` ask the same check as their plain read); 0d366980f54 (fix: `files.*` commands, see feature 8); 37eb8c4c856 (fix: `bots.fork.searchMemory` gives readers other than owner/assistant/self only MEMORY.md's shared lines, and needs a caller token).

Per-commit notes:

- `e97d3321ee0`: in `fork-memory-sharing.ts` an unproven (tokenless) caller now reads a bot only when that bot shares with all bots and every bot's agent may read it; the B40 test expectation that such a caller reads while another bot is on "no bots" was changed.
- `33bcdede323`: `agentSession.item`, `conversationOutline`, `continuationContext` (in `structured-agent-session-options-read.ts`) and `subscribe` now call the same sharing check as `agentSession.history`, and `nativeChat.subscribe` became app-only like `nativeChat.readSession`.

**Removals / upstream behaviour altered**: Raw transcript reads (`nativeChat.readSession`, `nativeChat.subscribe`) and all-history search refused to agents; upstream allowed them to any caller.

**Gotchas**: Every new read path that returns chat or memory content must call one of these asserts; the fixes above were all missed call sites.

---

## 6. Memory sharing settings, agents switch, bots created by bots [B43, B44, B45]

**What**: Bot settings get a Memory sharing group: all bots (default), chosen bots and projects, bots on the same project, or no bots. Choosing a bot by name syncs both sides (a bot on "no bots" becomes "chosen" with this bot); dropping it drops both; nothing else changes another bot, so "no bots" survives blanket changes. The page previews what saving does to other bots and how far Orca enforces it. A "Share with the agents it starts" switch: off refuses the bot's agents its memory, chats and what others share with it, fences its MEMORY.md and `memory/` folder (not the rest of its folder) and its chat logs, and makes the bot restricted. A bot made from another bot's offer card starts on "no bots".

**Why**: a0eaad0468f (decision 12, owner-only), 5919babb2c1 (plan 9.1), 40ebd350b5e (plan 5.2: a bot cannot reach memory it may not read by having a new bot made with the default).

**How**:

- `fork-memory-sharing.ts`: `setBotMemorySharing` (owner-only; validates bots and projects, `project_not_found`; applies `planMemorySharingChange` from `src/shared/fork-bots/fork-memory-sharing-plan.ts` and writes every changed bot). `readBotMemoryAgentsOn`, `readAllBotMemoryAgentsOff`, `setBotMemoryAgents` (kind `bot-memory-agents-off`). `startBotWithNoSharing(store, botId)` writes `none` and `await store.flush()`.
- Projects are stored via the fork store's `names` field: `store.write(kind, key, value, null, projects)` and `store.readNames(kind, key)` (added to `src/main/fork-store/fork-store.ts`, rekeyed on project id change).
- Hook for B45: `src/main/bots/bot-new-record.ts` calls `startBotWithNoSharing` (originally added in `bots-create.ts`; on `main` the call lives in `bot-new-record.ts`, `bots-create.ts` keeps `notifyForkBotsChanged`).
- `withForkAgentSettings` returns `null` from `resolveSessionInstructions` for an agent kept from its bot's memory (`keptFromItsBotsMemory`).
- RPC (`src/main/runtime/rpc/methods/fork-bots-memory-methods.ts`, `FORK_BOTS_MEMORY_METHODS`): `bots.fork.setBotMemorySharing`, `bots.fork.setBotMemoryAgents`, gated.
- UI: `ForkBotMemorySharing.tsx`.

**Tests**: `fork-memory-sharing.test.ts`, `src/main/fork-store/fork-store.test.ts` (names rekey), `src/main/runtime/rpc/methods/bots-create.test.ts`.

**Commits**: a0eaad0468f; 26ea1040ca1 (fix: note says no Claude Code sandbox on any OS, so shell is never blocked; file tools never open another bot's folder); 3823a82dfda (fix: chosen projects stored as record `names` so they follow Orca project-id changes; older settings keep the old list until re-saved); 5919babb2c1; a735d8f94db (fix: shorter switch detail; the agent limit moved to the group note); 19e99d66ae4 (fix: an agent kept out of its bot's memory gets no bot preamble or memory deltas even in the bot's home); 40ebd350b5e.

Per-commit notes:

- `26ea1040ca1`: the sharing note in `ForkBotMemorySharing.tsx` and `fork-en.json` stops saying shell commands are unblocked only "on Windows", since Orca turns on no Claude Code sandbox anywhere, and says file tools never open another bot's folder.
- `3823a82dfda`: chosen projects move out of the sharing value into the fork store record's `names` field, which `fork-store.ts` rekeys when Orca replaces a project id; settings saved earlier keep their old list until re-saved.
- `a735d8f94db`: the "Share with the agents it starts" switch gets a shorter detail line that fits the settings row, and the limit on which agents the bot may start moves into the group note.
- `19e99d66ae4`: `fork-agent-settings-wiring.ts` gives a worker running in its bot's home no bot preamble (which quotes MEMORY.md) and no memory deltas when the bot's agents switch is off.

**Removals / upstream behaviour altered**: None upstream (new settings).

**Gotchas**: Default must remain "all" with nothing stored, or every existing install becomes restricted. `startBotWithNoSharing` must flush before the bot is visible.

---

## 7. Claude file fence and its live refresh [B41]

**What**: Every Claude Code session working for a bot (own chat or agent) launches with `permissions.deny` rules that refuse its file tools: every other bot's home and Claude chat-log folders (whatever the sharing), every Codex home's `sessions` and `archived_sessions`, the fork settings file, and, for an agent whose bot keeps its agents out, its own bot's `MEMORY.md` and `memory/`. Shared memory is read only through `orca bot memory read`. The rules are recomputed before each message and pushed as live settings when changed. Shell commands are not covered (no Claude Code sandbox).

**Why**: b5487ccdb30 (plan 18 trial 2: deny rules hold in every permission mode). Fixes below.

**How**:

- `src/main/fork-bots/fork-memory-fence.ts`: `claudeRulePath` (`//c/...` form on Windows), `claudeLogFolderName` (non-alphanumerics to `-`), `forkFenceRules(input)` builds `Read(...)`/`Edit(...)` rules (also `<logs>-*` sibling folders unless that would catch the reader's own), `forkFenceRulesForSession(sessionId)` (throws `fork_fence_unknown` if the bot can't be told or the host isn't installed), `withForkClaudeFence(sessionId, options)` appends to `settings.permissions.deny`. Launched-fence bookkeeping: `plannedForkClaudeFence`, `recordForkLaunchedFence`, `forkLaunchedFence`, `noteForkLaunchedFence`, `forkClaudeFenceKey` (hash in relay keep-note). Codex homes: `codexHomeSessionsDir()/..`, `resolveOrcaManagedCodexHomePath()`, `hostAdditionalCodexHomePaths()`. Settings file: `store.file`.
- `src/main/fork-bots/fork-memory-fence-refresh.ts`: `refreshForkClaudeFence(session, sessionId, timeoutMs)` compares rules; if different and `claudeTakesFlagSettings(session)` is true, sends `applyFlagSettings({permissions: {...launched.permissions, deny: [...earlier, ...deny]}})`; else throws `fork_fence_stale`.
- Hooks: `claude-bot-session-options.ts` (launch), `claude-structured-message-options.ts` (before each input, "Fork: the newest bot file fence"). The bot's Tools note names `orca bot memory read --bot <name>` (`src/main/fork-bots/fork-bot-tools.ts`).

**Tests**: `src/main/fork-bots/fork-memory-fence-refresh.test.ts`, `fork-memory-sharing.test.ts`.

**Commits**: b5487ccdb30; 3e63590fb56 (fix: fail closed: a failed bot lookup stops the launch, and an unopenable orchestration db throws through the lookup); f823c1a7118 (fix: deny every other bot's home and logs regardless of sharing); 52cfe18e09e (fix: deny `orca-fork.json` to every bot session); 645c22982c2 (fix: refresh fence before each message via live settings); 8d0a943be7e (fix: fence every Codex home's logs, Orca's managed and per-account ones included); 2c022bf1c41 (fix: tools note tells bots to use `orca bot memory read`).

Per-commit notes:

- `f823c1a7118`: `fork-memory-fence.ts` now denies Read and Edit on every other bot's home and chat logs whatever the sharing, instead of only homes the bot may not read, closing edits to shared bots' memory.
- `52cfe18e09e`: the fence adds Read and Edit deny rules for the fork settings file `orca-fork.json` (`store.file`) to every Claude session working for a bot, its agents included.
- `645c22982c2`: adds `fork-memory-fence-refresh.ts` and a hook in `claude-structured-message-options.ts` that recomputes the fence before each input and sends changed rules as live settings, refusing input otherwise.
- `8d0a943be7e`: the chat-log rules now cover Orca's managed Codex home and every per-account Codex home's `sessions` and `archived_sessions`, not only `~/.codex`.
- `2c022bf1c41`: the bot Tools note in `fork-bot-tools.ts` now names `orca bot memory read --bot <name>` as the way to read memory another bot shares.

**Removals / upstream behaviour altered**: Claude sessions for bots now carry extra deny rules; upstream had none.

**Gotchas**: A live `permissions` object replaces the launch one wholesale, so it must re-include the earlier rules. Reattached kept processes record `deny: null` so the first message forces a refresh.

---

## 8. Bot-home fence for Orca's file, launch and terminal commands [B40, unlabelled fixes]

**What**: Orca's `files.*` commands, `orca agent launch`, `orchestration worker-start`, `agentSession.create`, `terminal.create` and pane splits refuse to read, write or start inside a bot's home (or a folder inside it) unless the caller is the owner, Orca itself, that bot's own chat, or its agent while the bot shares memory with its agents. `files.open` / `files.openDiff` (shown to the person) are exempt.

**Why**: 0d366980f54: a bot's home is a folder workspace, so `files.read` gave an agent another bot's raw MEMORY.md. 5822368db82 / 49dadfd993b: a launch into a bot's home gets that bot's preamble, memory and fence.

**How**:

- `src/main/fork-bots/fork-bot-home-files.ts` (path helpers in `bot-home-path-containment.ts`): `withForkBotHomeFiles(methods)` wraps each method (unary and streaming) to run `assertForkFilesTarget` (worktree overlap, `files.browseServerDir` path, terminal worktree, every path from `extractFileTargetPaths`); for `files.resolveTerminalPath` it also checks the returned `absolutePath` / `openTarget.absolutePath` (`assertLandedOutside`). Error `fork_bot_home_files`. Start guards: `assertForkBotHomeLaunch(ctx, target, cwd)`, `assertForkBotHomeStartAt(ctx, workspacePath, caller)`, `assertForkBotHomeStart(ctx, selector, cwd)`; error `fork_bot_home_launch`. The start path is `resolveTerminalStartupCwd(workspacePath, cwd)`.
- Hooks: `files.ts` exports `FILE_METHODS = withForkBotHomeFiles(FILE_METHOD_DECLARATIONS)`; `agent-launch-surfaces.ts` `assertForkAgentLaunchAllowed` (called from `agent-launch.ts`, which is at its line cap); `terminal-lifecycle-methods.ts` (create and pane split); `structured-agent-session-create-handler.ts`; `folder-worktree-placement.ts` (`assertForkBotHomeStartAt` with the already-resolved workspace) with `forkCaller` threaded from `worker-start-method.ts` through `local-worker-start.ts`.

**Tests**: `src/main/fork-bots/fork-bot-home-files.test.ts`.

**Commits**: 0d366980f54; 5822368db82 (fix: `orca agent launch` into any bot's home refused, not only the assistant's); ed83376aad9 (fix: check the path a terminal-artifact command names, not only its workspace); 49dadfd993b (fix: every start kind checked, `--cwd` honoured; judged by where the start lands, so the floating workspace's home folder no longer refuses a bot's own launches); 9a3d539a079 (fix: judge `resolveTerminalPath` by the resolved result, catching `../`, cwd, `~/`, `file://`); e1fe7e0053d (test only: call the guarded resolver as a unary handler); 9f643731dfa (fix: worker start checks the workspace it already resolved; selector lookups only when a home is at stake, and a failed lookup is left to the start, so `selector_not_found` no longer masks `terminal_busy`).

Per-commit notes:

- `ed83376aad9`: `fork-bot-home-files.ts` now resolves and checks the path that `files.resolveTerminalPath`, `files.readTerminalArtifact*` and `writeTerminalArtifact` name, not only `params.worktree`, against homes the caller may not open.
- `9a3d539a079`: the `files.resolveTerminalPath` guard checks the resolved path the command returns (`assertLandedOutside`), so `../`, a `cwd`, `~/`, `file://` and the terminal's own folder are caught.
- `e1fe7e0053d`: test-only change in `fork-bot-home-files.test.ts` that calls the guarded resolver as a unary handler, because passing a stream emitter failed the node typecheck.

**Removals / upstream behaviour altered**: Upstream file and start commands had no bot-home checks.

**Gotchas**: Never re-resolve a selector through a different resolver ahead of the start's own checks (9f643731dfa). Path checks must use resolved variants (`pathVariantsAsync`), not spelling.

---

## 9. Restricted bots start only fenceable agents; their chats stay on Claude [B42, unlabelled fixes]

**What**: A bot is restricted when its sharing is not "all" or its agents switch is off. A restricted bot (or its agent) may only start Claude Code chat agents on this computer; Codex, other agents, terminal agents and `--on` remote starts are refused with the reason. A restricted bot's own chats and agents' chats run only on Claude Code, however they are started (new chat, Chat open, `bots.update` agent change, automation's agent, model switch). The assistant's tool-free outside chats are exempt.

**Why**: 77e3c494b46 (decision 27). Fixes close bypasses.

**How**:

- `src/main/fork-bots/fork-fenceable-agents.ts`: `forkBotSharingRestricted`, `assertForkFenceableStart`, `assertForkWorkerStartFenceable(caller, named, start)` (restricted if the token's bot or the named chat's bot is; named can add, never lift), `assertForkAgentLaunchFenceable` (throws `AgentLaunchSurfaceUnavailableError` before effects), `assertForkAgentSurfaceFenceable` (again at chat/terminal creation), `assertForkUnfencedLaunchAllowed`, `withForkCodexAgentLaunch` (last stop for Codex), `forkSwitchKeepsClaude`, `assertForkSwitchFenceable`, `assertForkBotAgentFenceable`, `assertForkBotChatLaunchFenceable(owner, provider, toolFree)`. Error `fork_agent_not_fenceable`.
- Hooks: `worker-start-method.ts` (`assertForkWorkerStartFenceable(forkCallerOf(ctx), orchestrationCaller, ...)`), `agent-launch-surfaces.ts` (pre-effect and per-surface), `codex-structured-launch-resolution.ts` (`withForkCodexAgentLaunch`), `bots.ts` (`bots.update` and `bots.session.start` via `assertForkBotAgentFenceable`), `bot-structured-session-wiring.ts` (`assertForkBotChatLaunchFenceable` on every bot chat launch). The CLI sends the caller token on `agent launch`.

**Tests**: `src/main/fork-bots/fork-fenceable-agents.test.ts`.

**Commits**: 77e3c494b46; 69788fef1cc (fix: worker start judged by the caller token's bot too); 13234584ee7 (fix: `orca agent launch` follows the rule, before effects and again at surface creation); e08d8461929 (fix: `bots.session.start {agent}` and `bots.update {agent}` keep a restricted bot on Claude); 5281ec57643 (fix: check the agent a chat will actually run on, including no-agent-named, `bots.chat.open` and automations).

Per-commit notes:

- `77e3c494b46`: adds `fork-fenceable-agents.ts` and a check in `worker-start-method.ts` refusing restricted bots' non-Claude, terminal and `--on` worker starts, plus the Codex last stop in `codex-structured-launch-resolution.ts`.
- `69788fef1cc`: `assertForkWorkerStartFenceable` now also judges the bot proven by the caller token, so a named chat can add a refusal but never lift one.
- `13234584ee7`: the CLI sends the caller token on `agent launch`, and `agent-launch-surfaces.ts` refuses an unfenceable agent before effects and again at chat or terminal creation.
- `e08d8461929`: adds `assertForkBotAgentFenceable(botId, agent)` and calls it from `bots.update` and `bots.session.start` in `bots.ts` when an agent is named.
- `5281ec57643`: adds `assertForkBotChatLaunchFenceable(owner, provider, toolFree)` called in `bot-structured-session-wiring.ts` on every bot chat launch, and `bots.session.start` now checks the agent it will actually run on.

**Removals / upstream behaviour altered**: Some upstream start paths now refuse for restricted bots.

**Gotchas**: `agent-launch.ts` is at its line cap; put new checks in `agent-launch-surfaces.ts`.

---

## 10. Shared memory read, memory search and the project shortcut [B46, B47]

**What**: `orca bot memory read --bot <name>` returns another bot's memory as notes, each line naming its author and "for its owner", without lines written while acting for someone else (`· from: <source>`). Another bot's history is cut the same way. `orca bot memory search --query` searches readable bots. Project Settings > Bots gets "Share memory among its bots", which writes each assigned bot's own sharing (adds the project to "chosen" bots; "all"/"project" already share; "no bots" left alone and named), previewed before use.

**Why**: 9a538d4c6bf (plan 9.4), bed2e11585f (plan 6.2: each bot's page holds the truth).

**How**:

- `src/main/fork-bots/fork-shared-memory.ts`: `sharedMemoryNote(botName, memory)` (uses `parseBotMemoryFacts`, `fenceQuotedText`), `sharedMemoryHistory(rows)`.
- RPC in `fork-bots-memory-methods.ts`: `bots.memory.read`, `bots.fork.searchMemory`, `bots.fork.setProjectMemorySharing` (all gated).
- `fork-memory-sharing.ts` `setProjectMemorySharing` using `planProjectMemoryShortcut` and `projectSharesMemory` from `fork-memory-sharing-plan.ts`.
- CLI: `src/cli/fork-bots/bot-memory-read.ts` (`FORK_BOT_HANDLERS`: `bot memory read`, `bot memory search`), specs in `src/cli/fork-bots/bot-file-spec.ts`, wired in `src/cli/bots/bot-handler-groups.ts`.
- UI: `ForkProjectMemoryShortcut.tsx` mounted in `ForkProjectBotsSection.tsx`.

**Tests**: `fork-memory-sharing.test.ts`, `src/main/fork-assistant/assistant-memory-search.test.ts`.

**Commits**: 9a538d4c6bf, bed2e11585f, 37eb8c4c856 (memory search fix, also listed under feature 5).

Per-commit notes:

- `9a538d4c6bf`: adds `fork-shared-memory.ts`, the gated `bots.memory.read` RPC and the `orca bot memory read --bot` CLI, returning another bot's memory as authored notes without "from:" lines.
- `bed2e11585f`: adds `bots.fork.setProjectMemorySharing`, `planProjectMemoryShortcut` in `fork-memory-sharing-plan.ts` and the `ForkProjectMemoryShortcut.tsx` row in Project Settings > Bots, owner-only.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Memory search beyond the owner, assistant and self must use the same filter as `bots.memory.read` (37eb8c4c856 touched `src/main/fork-assistant/assistant-memory-search.ts`).

---

## 11. "Continue with another model" [B48, B49]

**What**: At a usage limit the notice offers "Continue with another model" in place of Hand off: pick agent and model and the chat goes on there. Because a chat record is pinned to one provider, the chat continues in a new record that takes the old one's place: name, project filing, acts-for grant, the bot's Chat pointer, its Runs, and queued messages move over. The saved chat rides the new record's first turn; the view shows a "Continued on ..." divider; the old chat closes with history kept. Bot settings (rules, skills, plugins, fence) re-apply on the new launch; a restricted bot's chat may switch only to Claude Code and the dialog offers only Claude. A bot's tab names the agent its record runs.

**Why**: 10553f30fd9 (decision 20/21, plan 5.7), 91a67452eeb (keep the bot's rules or refuse, decision 27).

**How**:

- `src/main/fork-bots/fork-continue-with-model.ts`: `continueChatWithModel({runtime, catalog}, caller, request)` (owner-only), `readSwitchableChat`, `readChatSwitchLimit` (`{onlyClaude}`), error `fork_chat_not_switchable`. Order on `main`: fence check; refuse if `host.deps.hasOpenDispatch(record)`; chain limit; build seed; start the new record at rest; then under `underBotChatLock` close the old chat, `recordChatContinuation`, `recordChatSeed`, carry grant, move Chat pointer, filing, name; on failure undo each step (`undoStep`); then `handOverChatRuns` (local wrapper over upstream `handOverCoordinatorChatRuns`) and `retireChatGrant`; then `carryQueuedMessages` (failure logged).
- `src/main/fork-bots/fork-chat-continuation.ts`: kinds `chat-continued-from` / `chat-continuation-seed`, `MAX_CHAT_RECORDS = 12`, `recordChatContinuation`, `readChatContinuation`, `readChatContinuedFrom`, `readChatChain`, `isContinuedChat`, `dropChatContinuation`, seed helpers. `fork-session-bot.ts` follows this chain so the new record is still the bot's agent.
- `src/main/bots/bot-chat-lock.ts`: `underBotChatLock(botId, work)` (moved out of upstream's `runtimeBotChats`).
- `src/main/fork-bots/fork-chat-tab-agent.ts`: `forkChatTabAgent` used in `bot-session-tab-show.ts`; `bot-chat-session.ts` no longer replaces a bot's Chat because it runs on another agent.
- Shared: `src/shared/fork-bots/fork-continue-with-model.ts` (`ForkContinueWithModel` schema, `MAX_FORK_CONTINUATION_PROMPT_LENGTH = 200_000`, `ForkContinueWithModelLimitParams`), `src/shared/fork-bots/fork-model-switch.ts` (`ForkModelSwitch`, `readForkModelSwitch`). `took-over-notice.ts` gains `continued` and `tookOverNoticeLabel` / `tookOverPrompt` name the agents. `journal-storage-schema.ts` adds `continued: {fromAgent, agent, model}`.
- RPC (`fork-bots-continue-methods.ts`): `bots.fork.continueWithModelLimit`, `bots.fork.continueWithModel` (gated). Other methods in that file belong to other areas.
- UI: `ForkContinueWithModel.tsx` (+ `.fixture.tsx`) mounted by `NativeChatUsageLimitActions.tsx`; `ForkModelSwitchDivider.tsx` in `NativeChatBotCreatedRow.tsx`; mobile divider in `mobile/src/session/native-chat/transcript/MobileNativeChatBotRowNotes.tsx`.

**Tests**: `fork-session-bot.test.ts` (continued chain). No dedicated switch test found.

**Commits**: 10553f30fd9; 91a67452eeb; 6908d24f932 (fix: make the new record before stopping the old; Runs and grant retire only after; failure restores pointer and filing and deletes the new record); a96bbd6fb37 (fix: hand Runs to the new record via coordinator hand-over; refuse a chat that is itself a worker with an open task); 78b34b6cb46 (fix: every undo step runs and logs; queued-carry failure logged not fatal; take the per-bot Chat lock); 92edbb7de7a (fix: mobile and chat lists name both agents instead of "Took over " blank).

Per-commit notes:

- `6908d24f932`: `fork-continue-with-model.ts` now creates the new record at rest before stopping the old chat, retires Runs and grant only after the first turn, and undoes pointer and filing on failure.
- `a96bbd6fb37`: the switch hands the old chat's Runs to the new record through upstream's coordinator hand-over, repointing unread run mail, and refuses a chat that is a worker with an open task.
- `78b34b6cb46`: each undo step runs and logs its own failure, a queued-message carry failure is logged instead of failing the RPC, and the switch takes `underBotChatLock` from the new `bot-chat-lock.ts`.
- `92edbb7de7a`: `took-over-notice.ts` and the mobile row notes name the agent a continued chat moved from and to, instead of drawing "Took over " with a blank name.

**Removals / upstream behaviour altered**: Hand off replaced by this action at the usage-limit notice; upstream `bot-chat-session.ts` replaced a bot's Chat when its agent differed, now kept.

**Gotchas**: `fork-continue-with-model.ts` was later extended by other areas (seed-on-next-message, `cut` for rewind); describe its final shape, not 10553f30fd9's first-turn version. The continuation record must be written before the new record's first launch, or the lookup sees no bot.

---

## 12. Show an agent's chat beside its bot's chat [B50]

**What**: "Show beside chat" on an agent row under a bot chat (right-click in the Chats panel, or the sidebar workspace menu) opens the bot chat with the agent's own live chat in a side panel, typeable, without switching workspace. Clicking the row still opens the agent's workspace.

**Why**: 13e6591823b. dda17b8c097: a row with no Dispatch showed the workspace's one chat tab, possibly someone else's.

**How**: Renderer only. `fork-beside-chat-store.ts` (`showBesideChat`, `closeBesideChat`, `useBesideAgentChat`), `show-agent-beside-chat.ts` (`showAgentBesideChat`, `botChatTakesBesidePanel`), `ForkShowBesideChat.tsx` (`ForkWorkerBesideMenu`, `ForkBesideChatScope`, `ForkShowBesideChatMenuItem`), `ForkBesideAgentPanel.tsx`, `ForkBesideChatFrame.tsx`. Hooks: `BotChatTreeWorkerRow.tsx`, `BotChatTreeGroup.tsx`, `BotChatsPanel.tsx`, `BotSidebarChats.tsx` (`ForkBesideChatScope`), `WorktreeContextMenuPopup.tsx` (menu item), `StructuredAgentSessionPaneOverlayLayer.tsx` (wraps the pane in `ForkBesideChatFrame`).

**Tests**: None found.

**Commits**: 13e6591823b, dda17b8c097 (fix: without a Dispatch open only the chat the row's pane key names; else open the workspace with a toast).

**Removals / upstream behaviour altered**: None.

**Gotchas**: `StructuredAgentSessionPaneOverlayLayer.tsx` is an upstream hot file.

---

## 13. Streaming calls pass the central guards

**What**: Streaming RPC methods get the same guarded call context as unary ones, so the fork caller is resolved and the assistant/look-around guards run.

**Why**: db03aa3846e: streaming methods got the unguarded context and failed closed only by accident.

**How**: `src/main/runtime/rpc/dispatcher.ts`: the streaming path uses `guardedRpcCallContext(...)` (awaited if a Promise) instead of `rpcCallContext`, and the `rpcCallContext` import is dropped. The assistant checks added beside it (`assistantOwnerNeedsApproval`, `holdForOwner`) belong to the assistant area.

**Tests**: Not identified.

**Commits**: db03aa3846e.

**Removals / upstream behaviour altered**: Upstream's unguarded streaming context replaced.

**Gotchas**: `dispatcher.ts` is upstream-hot; keep the change to the context line.

---

## Coverage

52 of 52 commits owned by this file referenced and described in a prose clause (checked by script against the Appendix A rows for this section), `bdfd3c616fe` included (feature 3a).

## Unverified

- The plan/decision numbers (plan 5.x, 9.x, decisions 12, 20, 21, 26, 27, 28) are quoted from commit messages and code comments; the plan document itself was not found in `docs/` and was not read.
- Test coverage for features 2, 12 and 13 was found by filename grep only; individual test cases were not read.
- The exact edit of db03aa3846e was inferred from commit messages plus the current call sites (`bots.ts`, `bot-structured-session-wiring.ts`, `dispatcher.ts`); its diff was not read. Per-commit notes for the other fix commits come from commit messages and `--stat`; the diffs of `e08d8461929`, `5281ec57643` and `0d38abac485` were read.
- PR numbers for these commits were not looked up (`gh` not queried).
