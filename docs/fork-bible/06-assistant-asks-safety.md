# 06. The assistant asks first: policy, holds and hardening

The assistant (Willy, the fork's built-in bot) may do almost anything Orca can do, but a fixed set of actions is **held as an "ask"** instead of running: the call returns a plain "queued for your owner" result, the ask appears as a card in the assistant's panel, and the owner approves (Orca then runs the stored call once, as the owner) or declines. This area switches on every ask-first kind from the A06 classification table (send outside, shared work, change another bot, bot reach, schedule, delete, project settings), adds three further hold paths that are not Orca RPC commands (tool calls through Orca's MCP relay, browser actions on payment pages, and an outside chat's reply form), and adds the owner's controls around them: the activity list with undo, "always allow" per kind with narrowing, the provider check, and a separate agent for the tool-less parts. About half the commits are hardening fixes that closed bypasses found in review. The classification table itself (`ask-first-commands.ts`, `command-classification.ts`), the ask store, the hold step skeleton and approval runner were created earlier (A06, A19, A20; other area files); this area extends them and owns their final shape below.

Everything here applies only when the caller **is the assistant** (`fromAssistant`, see A30) and is not the owner's own proven turn. Every other bot, agent, terminal or the owner's own `orca` CLI runs as stock.

---

## Hold pipeline (shared by all features)

How a call becomes an ask, final shape on `main`. Replayers need this before any feature below.

| Step | Where                                                              | What                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `src/main/runtime/rpc/rpc-call-context.ts` `guardedRpcCallContext` | Refusing guards run first (`assertAssistantOwnSettingsCaller`, `assertAssistantSettingsCaller`, `assertMayReadAssistant`, `assertMayTypeIntoAssistantChat`, ...) so an agent's forbidden call is refused, never queued. `noteAssistantOutsideRead` taints chats here (see F11).                                                                                                                           |
| 2    | `src/main/runtime/rpc/dispatcher.ts` `invokeUnary`                 | Upstream hook: right after the guarded context is built and **before** client-hosted/desktop browser routing, `const held = await holdForOwner(request, context, runtimeAskAnnouncer(runtime)); if (held) return 'ranForOwner' in held ? held.ranForOwner : held`.                                                                                                                                        |
| 3    | `src/main/fork-assistant/assistant-ask-hold.ts` `holdForOwner`     | Returns null (run normally) unless `fromAssistant(...)`. Skips if `assistantOwnerUsesSharedRoute`. Looks up `askFirstRule(method)`. Applies `rule.applies`, `rule.prepare`, `namingCallerBot`, `rule.snapshot`, computes `kind`, `summary`, `botNames`, `recipients`. If always-allowed (F11) runs it as owner and returns `{ranForOwner}`; else `queueAsk` and returns `{heldForOwner:{askId,message}}`. |
| 4    | `askFirstRule(method)` lookup order                                | `RULES` (registered via `holdsForOwner`) -> `GOOGLE_ASK_RULES` -> `TOOL_ASK_RULES` -> `SPENDING_ASK_RULES` -> `OUTSIDE_ASK_RULES` -> `kindRule(method)`. Tables are read at call time because their modules import code that loads the dispatcher (circular import).                                                                                                                                      |
| 5    | `src/main/fork-assistant/assistant-ask-store.ts` `queueAsk`        | Fork-store namespace `assistant.ask`. Dedupe by `askFingerprint(method, params)` (sha256 of method + key-sorted JSON). Same waiting ask -> `repeat:'waiting'`; same declined within `ASSISTANT_ASK_DECLINE_MEMORY_MS` (24 h) -> `repeat:'declined'`. Unanswered asks go `stale` after `ASSISTANT_ASK_STALE_MS` (7 days). Each new ask writes an activity line.                                            |
| 6    | `src/main/ipc/fork-bots/assistant-ask-handlers.ts`                 | `forkBots:approveAsk` -> `claimAsk(id,'approve')` -> `runApprovedAsk(ask, ownerCall(runtime))` -> `noteAskInChat`; answers `{ok:false,message}` when the run failed (e4952c51e8c). `forkBots:declineAsk` similarly. All handlers require `event.senderFrame === event.sender.mainFrame`.                                                                                                                  |
| 7    | `src/main/fork-assistant/assistant-ask-run.ts` `runApprovedAsk`    | `rule.recheck(ask, call)` (refuse if the target changed), then `rule.run(ask)` if the rule has one, else `call(ask.method, ask.params)` as the owner; `finishAsk` records `done`/`failed`.                                                                                                                                                                                                                |

Caller identity fields `botToken`, `callerSessionId`, `forkCallerToken` are stripped from stored params (`storedParams`) and from the summary line (`paramsLine`).

---

## F1. Only Orca's tool servers, and held relay tool calls [A22]

**What**: The assistant's chats with tools (its own "yours" chats and its workers, not outside chats) get only the MCP servers Orca hands them. On Claude: strict MCP config and Claude Code's built-in Chrome tools denied. On Codex: apps, plugins and every server in the owner's `~/.codex/config.toml` disabled. Every `tools/call` the assistant sends through Orca's tool relay is classified by tool name; a sending, deleting or spending tool is answered with a normal MCP tool result saying it is queued. Approval stores a one-time pass; the assistant is told to repeat the exact call, which then goes through once.

**Why**: Plan 4.4 / P11: the ask-first rules can only see connector calls that go through Orca's relay; a provider's own connectors would bypass them. Outside servers' tool names cannot be listed ahead, so the rule (verbs in the name) is classified, not a name list.

**How**:

- `src/main/fork-assistant/assistant-provider-tools.ts`:
  - `isAssistantSessionWithTools(sessionId)`: `forkBotOfSession(sessionId)?.botId === assistantBotId()` and (agent worker, or `recordedAssistantChatKind(sessionId) !== 'outside'`).
  - `withAssistantClaudeServersOnly(sessionId, options)`: sets `strictMcpConfig: true` and appends `CLAUDE_CHROME_TOOLS = 'mcp__claude-in-chrome'` to `disallowedTools`. Hook: `src/main/claude/structured/launch/claude-bot-session-options.ts` wraps its returned options.
  - `readCodexConfigServers()`: parses `[mcp_servers.<name>]` tables from `$CODEX_HOME/config.toml` (default `~/.codex`), cached in module state; called at `startAssistant` and on each Codex launch.
  - `withAssistantCodexAppsOff(sessionId, threadConfig)`: returns `{ 'mcp_servers.<name>.enabled': false ..., ...threadConfig, 'features.apps': false, 'features.plugins': false }`. Hook: `src/main/fork-bots/fork-fenceable-agents.ts` (`withForkCodexPlugins(sessionId, withAssistantCodexAppsOff(sessionId, threadConfig))`).
- `src/main/fork-assistant/assistant-tool-hold.ts`:
  - `answerHeldToolCall(owner, body, res, server)`. Hook: `src/main/bots/tool-relay/bot-tool-relay.ts`, after the body is read and before forwarding: `if (answerHeldToolCall(grant.owner, body, res, serverId ?? credentialId)) return`.
  - Handles single JSON-RPC messages and batches. In a batch with any held call, held calls get queue replies, other `tools/call` entries get `isError` results with `BATCH_HELD_TEXT`, non-tool entries with ids get JSON-RPC error `-32000`.
  - Pass store: fork-store namespace `TOOL_PASS = 'assistant.toolPass'`, key = `askFingerprint('relay.toolCall', {server, tool, arguments})`, value = approval time, valid `TOOL_PASS_MS` = 30 min, deleted on use or expiry. A batch passes only if every held fingerprint is distinct and has a fresh pass.
  - `TOOL_ASK_RULES['relay.toolCall']` has a `run` that writes the pass and returns "Make that exact tool call again now".
  - Asks carry `chatSessionId: forkBotHomeChat(assistant)` (the relay knows the bot, not the chat).

**Tool-name classification table** (`askFirstToolKind(name, args)`). Name split into words: camelCase split to `_`, lowercased, split on non-alphanumerics. First match wins in this order:

| Order | Kind           | Any word in                                                         |
| ----- | -------------- | ------------------------------------------------------------------- |
| 1     | `spend`        | `purchase buy pay payment payout charge refund checkout transfer`   |
| 2     | `delete`       | `delete remove trash destroy`                                       |
| 3     | `send-outside` | `send forward post reply publish share invite comment merge submit` |
| -     | free           | none of the above, and no meta word                                 |

**Meta tools** (name has a word in `execute exec workbench bash`, and no own kind): walk `args` recursively.

| Found in args                                                                                                                                                                                             | Result                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| String values under keys `tool_slug toolSlug tool tool_name toolName slug action`                                                                                                                         | each is a named call, classified by the table above; any `spend` wins, then `delete`, then first `send-outside` |
| A key whose words include `command commands cmd script bash shell python javascript snippet program`, or `code` alone / `code` with `execute exec run source`, holding a non-empty string or string array | opaque                                                                                                          |
| A named call that is itself a meta tool, with no nested named calls beside it                                                                                                                             | opaque                                                                                                          |
| No kind found and (opaque or no named calls)                                                                                                                                                              | `send-outside` (asks)                                                                                           |
| Named calls, all free, nothing opaque                                                                                                                                                                     | free                                                                                                            |

**Tests**: `src/main/fork-assistant/assistant-tool-hold.test.ts`, `src/main/fork-assistant/assistant-provider-tools.test.ts`.

**Commits**: `5028566b085` (feature). `226bc617777` added `forward`, `payout`, `charge`, `buy`, payment/refund/transfer words and meta-tool classification by argument. `56eb72e0b38` nested meta tools classified with their own args, code beside an `action`/`slug` key counts as opaque. `f4af1bc17d2` moved the pass from an in-memory set to the fork store with a 30-minute expiry and set the ask's chat to the assistant's home chat.

Per-commit notes:

- `5028566b085`: added `assistant-provider-tools.ts` and `assistant-tool-hold.ts` with their test, and hooked them into `bot-tool-relay.ts`, `claude-bot-session-options.ts`, `fork-fenceable-agents.ts` and `assistant-startup.ts`, so the assistant's chats get only Orca's servers and its sending relay tool calls are held.
- `226bc617777`: widened the word lists in `assistant-tool-hold.ts` so `forward_email`, `create_payment_intent`, `create_payout` and `buy_*` tools ask, and sorted meta tools such as Composio's multi-execute by the tools their arguments name.
- `f4af1bc17d2`: moved the approval pass from an in-memory set to the fork store with a 30-minute expiry, and stored relay asks with the assistant's home chat (via `fork-session-bot.ts`) so the approval note reaches a chat.
- `56eb72e0b38`: changed `assistant-tool-hold.ts` so a meta tool nested inside another is classified with its own arguments, and code to run beside an `action` or `slug` key counts as opaque and asks.

**Removals / upstream behaviour altered**: For the assistant only, Claude launches get `strictMcpConfig` (the user's global/project MCP configs are not loaded) and lose `mcp__claude-in-chrome`; Codex threads lose apps, plugins and the user's configured servers.

**Gotchas**: `bot-tool-relay.ts` and `claude-bot-session-options.ts` are upstream files; keep the hooks one line. The Codex server list is read asynchronously, so the first launch after a config edit may use the previous list (it is re-read at every launch "for the next one").

---

## F2. Google sends: email, invites, shares, doc comments [A23]

**What**: `google.gmail.send`, `google.calendar.create` (with invitees), `google.calendar.update` (event has other people), `google.calendar.respond`, `google.drive.share` and `google.docs.comment` from the assistant become asks. The ask stores the Google account the assistant would have acted as; email asks pin the draft's message id; event-update asks pin the event JSON. Approval refuses a changed draft or event.

**Why**: Commit `a4da9ef7622`: an email is sent by naming a draft, and a draft can change after the owner saw the ask; the assistant's token ends at restart and approval runs as the owner, so the account must be stored.

**How**: `src/main/fork-assistant/assistant-ask-google.ts` `GOOGLE_ASK_RULES`. `withAccount` uses `googleCallerAccount` (`src/main/runtime/rpc/google-caller-api.ts`). `readDraft` fetches `${GMAIL}/drafts/<id>?format=metadata` via `googleApi(account).find` and `parseDraftRef`; `readEvent` uses `getCalendarEvent`.

| Method                    | Asks when                                                           | Snapshot / recheck                                                                 | Recipients (for narrowing) | Summary                                                |
| ------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------ |
| `google.gmail.send`       | always                                                              | draft `{messageId,to,cc,bcc,subject}`; refuse if draft gone or `messageId` differs | To, Cc, Bcc headers        | `Send the email "<subject>" to <to, cc, bcc>`          |
| `google.calendar.create`  | `with` non-empty                                                    | none                                                                               | `with`                     | `Create the event "<title>" and invite ...`            |
| `google.calendar.update`  | `with` or `without` non-empty, or the event has a non-self attendee | event JSON; refuse if changed                                                      | none                       | `Change the event <ref>, which has other people on it` |
| `google.calendar.respond` | always                                                              | none                                                                               | none                       | `Answer the invitation <ref>: <answer>`                |
| `google.drive.share`      | always                                                              | none                                                                               | `with`                     | `Share <ref> with ... as <role>`                       |
| `google.docs.comment`     | always                                                              | none                                                                               | none                       | `Comment on <ref>: "<text>"`                           |

Free in the Google namespace (from `FREE_COMMANDS.google`): `gmail.draft`, `gmail.modify` (archive/label), `drive.upload/move/mkdir/download`, `docs.create/append/replace`, `sheets.*` writes, `calendar.calendars`, `calendar.suggestTime`, and any read-named command.

**Tests**: `src/main/fork-assistant/assistant-ask-hold.test.ts`.

**Commits**: `a4da9ef7622`; `f30909283d6` added the `recipients` functions.

**Removals / upstream behaviour altered**: None (assistant-only).

**Gotchas**: rules live in a table, not `holdsForOwner` registration, because of the dispatcher import cycle.

---

## F3. Switching on the generic kinds: the classification table [A24, A26, A27, A28]

**What**: Every kind of the A06 table now asks: `send-outside`, `shared-work`, `change-bot`, `schedule`, `bot-reach`, `delete`, `project`. Commands without a rule of their own get a generic rule: the owner sees `<method> <params JSON, clipped>` and approval runs the stored params as the owner. A test fails if any listed command has no rule.

**Why**: Plan 5.1 / 5.4. Commit messages for A24 to A28. Project settings are owner-only (decision 28), so for the assistant they become asks instead of refusals.

**How**: `src/main/fork-assistant/assistant-ask-kinds.ts`:

- `SWITCHED_ON` = all seven kinds.
- `kindRule(method)`: `classifyCommand(method)`; free/unclassified/not switched on -> undefined. `OWN_RULES['connector.act']` first. Else generic `{summary, applies?, kind?}` where `applies = WHEN[method] ?? (entry.when ? params => notItself(params, true) : undefined)`, and `kind = reachInAnotherHome` for the file-write commands.
- `classifyCommand` in `src/main/fork-assistant/command-classification.ts`: listed in `ASK_FIRST_COMMANDS` -> that; namespace in `FREE_NAMESPACES` -> free; last segment matches `READ_COMMAND_NAME` or in `FREE_COMMANDS[namespace]` -> free; namespace in `ASK_FIRST_NAMESPACES` (`accounts` -> `bot-reach`) -> that; else `unclassified` (and the classification test fails).

### What asks: full table (`src/main/fork-assistant/ask-first-commands.ts` `ASK_FIRST_COMMANDS`)

`send-outside` (always):
`google.gmail.send`, `google.calendar.respond`, `google.drive.share`, `google.docs.comment`, `connector.act` (see note), `connector.reply`, `connector.react`, `connector.slackMirror.post`, `linear.addIssueComment`, `linear.issueAddComment`, `linear.commentEdit`, `github.addIssueComment`, `github.addPRReviewComment`, `github.addPRReviewCommentReply`, `github.setPRCommentReaction`, `github.uploadAttachment`, `github.project.addIssueCommentBySlug`, `github.project.updateIssueCommentBySlug`, `gitlab.addIssueComment`, `gitlab.addMRComment`, `gitlab.addMRInlineComment`, `jira.addIssueComment`, `webhooks.call`, `artifacts.publish`, `artifacts.share`, `artifacts.unshare`, `bots.share.publish`, `skills.share`.
`send-outside` (conditional): `google.calendar.create`, `google.calendar.update` (when the event has other people; F2).

`connector.act` note: `OWN_RULES` makes it ask unless `params.verb` is in `find capabilities places read check`; summary `Slack <verb> <ref>: "<args.text|body|title>"`.

`shared-work` (always): `github.mergePR`, `github.setPRAutoMerge`, `github.requestPRReviewers`, `github.removePRReviewers`, `github.updatePR`, `github.updatePRState`, `github.updatePRTitle`, `github.markPRReadyForReview`, `github.markPRDraft`, `github.createIssue`, `github.updateIssue`, `github.project.updateIssueBySlug`, `github.project.updateIssueTypeBySlug`, `github.project.updateItemField`, `github.project.clearItemField`, `github.project.updatePullRequestBySlug`, `github.resolveReviewThread`, `gitlab.mergeMR`, `gitlab.updateMR`, `gitlab.updateMRReviewers`, `gitlab.updateMRState`, `gitlab.createIssue`, `gitlab.updateIssue`, `gitlab.resolveMRDiscussion`, `linear.createIssue`, `linear.updateIssue`, `linear.saveIssue`, `linear.createProject`, `linear.issueCreate`, `linear.issueSetState`, `linear.issueUpdateTask`, `linear.issueRelationWrite`, `linear.issueAttachLink`, `jira.createIssue`, `jira.updateIssue`, `git.push`.

`delete` (always): `bots.delete`, `google.calendar.delete`, `agentSession.delete`, `bots.groups.delete`, `aiVault.deleteSession`, `webhooks.delete`, `linear.commentDelete`, `github.project.deleteIssueCommentBySlug`, `skills.delete`, `artifacts.delete`, `worktree.rm`, `worktree.forceDeleteBranch`, `repo.rm`, `folderWorkspace.delete`, `projectGroup.delete`, `projectHostSetup.delete`.
`delete` (conditional): `automation.delete` (schedule not the assistant's own), `bots.memory.forget`, `bots.work.forget` (another bot), `files.delete` (outside the assistant's home).

`change-bot` (always): `bots.create`, `bots.takeOver`, `bots.avatar.upload`, `bots.avatar.slackIcon.upload`, `bots.groups.create`, `bots.groups.update`, `bots.groups.reorder`, `bots.fork.setBotAgentRules`, `bots.fork.setBotSkill`, `bots.fork.setBotClaudePlugin`, `bots.fork.setBotCodexPlugins`, `bots.fork.setBotMemorySharing`, `bots.fork.setBotMemoryAgents`, `bots.fork.setBotReportsTo`, `bots.import.done`, `bots.share.prepare`, `bots.share.stop`.
`change-bot` (another bot only): `bots.update`, `bots.fork.proposeSoul`, `bots.fork.proposeSkill`, `bots.fork.continueWithModel`, `bots.fork.switchChatModel`, `bots.fork.rewindChat`, `bots.fork.handoffChat`, `bots.fork.finishChat`, `bots.fork.unarchiveChat`, `bots.memory.edit`, `bots.memory.undo`, `bots.tidyUp.now`, `bots.tidyUp.undo`, `bots.lookAround.set`, `bots.chat.reset`; `agentSession.respondToApproval`, `agentSession.respondToQuestion` (session not the assistant's).
`change-bot` (inside another bot's home; may be re-kinded to `bot-reach`, see F6): `files.write`, `files.writeIfUnchanged`, `files.createFile`, `files.rename`, `files.writeBase64`, `files.writeBase64Chunk`, `files.copy`, `files.createDir`, `files.createDirNoClobber`, `files.commitUpload`, `files.replaceWithUpload`.

`bot-reach` (always; including the assistant's own reach): `bots.tools.add|update|remove|connect|setHostMcpServers|finishSignIn|signIn.start|signIn.finish`; `bots.fork.assistantSettings`, `setAssistantAlwaysAllow`, `setAssistantToolFreeAgent`, `setAssistantLimits`, `setAssistantRoutines`, `setAssistantFollowUps`, `checkAssistantProvider`, `reviewAssistantChatsNow` (refused to every agent earlier by `assistant-own-settings-gate.ts`); `bots.composio.add|remove|connect|disconnect|setKey|removeKey|declineKey|setUpEvents|eventsByHand|startSetup|setup`; `bots.slack.setUpApp|adoptApp|saveGrant|forgetGrant|setPostAs|remove|handOff`; `bots.github.setDefaultBot|unlink`; `bots.linear.setDefaultBot|unlink`; `bots.connect.start|redeem`; `bots.connector.offer`; `bots.access.decide|redeem`; `bots.googleSetup.start|answer|write|importHostKey`; `google.bot.set`, `google.bot.connected`, `google.default.set`, `google.disconnect`, `google.signIn.start`, `google.finishSignIn`, `google.client.import`; `mcpServers.add|update|remove|copy|move|connect|setAgentEnabled|setWorkspaces|setSharedProcess|agentFiles.allow|signIn.start|signIn.finish|signOut`; `skills.install|installBundle|removeInstall|commitUpload|autoUpdateBundledOrca`; `plugins.install|uninstall|update|setEnabled|setSystemEnabled|consent`; `linear.connect|disconnect|selectWorkspace`; `jira.connect|disconnect|selectSite`; `bitbucket.connect|disconnect`; `orcaAccount.signIn.start|signIn.complete|signOut|selectOrg`; `pairedServerAsks.allow|disallow|decide`; `settings.update`, `settings.mutateAgentLaunch`; and every non-read `accounts.*` (namespace rule).

`schedule`: `automation.create` (runs a bot other than the assistant), `automation.update` (not the assistant's own schedule), `webhooks.pause`, `webhooks.rotate` (always).

`project` (always): `bots.fork.setProjectBots`, `setProjectInstructions`, `setProjectLeader`, `setProjectReportsTo`, `setProjectMemorySharing`, `setProjectComputer`, `setDefaultComputer`, `setBotProject`, `approveProjectJoin`; `project.update`; `projectGroup.create|update|updateMany|moveProject|importNested`; `projectHostSetup.create|clone|update|setupExistingFolder`; `repo.add|clone|create|update|setHidden|setBaseRef|addRemote`.

### What is free (`command-classification.ts`)

| Rule                                    | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FREE_NAMESPACES` (whole namespace)     | `agentActivity agentCliUpdate agentHooks agentSessionAttachment agentTeams clipboard computer desktop desktopBrowserBridge diagnostics emulator environment layout linkPreview managedRuntime markdown mobileWeb nativeChat network notifications preflight reference runtime runtimeEnvironment session sidebarInputs sidebarSession speech stats status terminal terminalDaemon ui updater usage workspacePorts workspaceCleanup browser orcad managedServer ssh host mobileRelay pairing hostedReview` (browser spending is judged by page, F7)                                                        |
| `READ_COMMAND_NAME` on the last segment | regex `^(get                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | list | read | show | search | status | check | find | preview | query | describe | watch | subscribe | inspect | count | diff | log | fetch | peek | probe | lookup | stat | has | is  | can | which | whoami | capabilities | catalog | detect | wait | outline | history | tree | roster | recent | summary | info | view | stream | tail | poll | unsubscribe | health | ping | current)(?=[A-Z] | $)` |
| `FREE_COMMANDS`                         | per-namespace word lists in `command-classification.ts` lines 65-103 (agent, agentSession, aiVault, artifacts, automation, bots, connector, files, folderWorkspace, git, github, gitlab, google, jira, linear, mcpServers, orcaAccount, orchestration, pairedServerAsks, plugins, projectGroup, repo, settings, skills, webhooks, worktree). Copy the file verbatim; notable: `files.saveBegin/saveChunk/saveCommit/uploadBegin/uploadCommit/writeTerminalArtifact` are free (F6), `google.gmail.draft` free, all `orchestration.*` messaging free, `git.*` local operations free (only `git.push` asks). |

### `WHEN` conditions as code (`assistant-ask-kinds.ts`)

| Method(s)                                             | Asks when                                                                                                                                                                                                                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentSession.respondToApproval`, `respondToQuestion` | `forkBotOfSession(envelope.sessionId ?? sessionId)?.botId !== assistant`                                                                                                                                                                                      |
| file writes (11 methods above)                        | `inAnotherHome`: `worktree` or `path` selector names (via `namesHome`) the home folder or `folderWorkspaceId` of any bot other than the assistant                                                                                                             |
| `automation.create`                                   | `notItself(params)`: any bot named (`botId`, `bot.botId`, `updates.bot.botId`) is not the assistant, or none is named                                                                                                                                         |
| `automation.update`, `automation.delete`              | `anotherSchedule`: no `id` -> `notItself`; else any named bot is not the assistant, or `runtime.showAutomation(id).bot?.botId !== assistant`, or the lookup throws                                                                                            |
| `files.delete`                                        | `outsideOwnHome`: selector does not name the assistant's home                                                                                                                                                                                                 |
| any other command with a `when` string                | `notItself(params, callerDefault=true)`: if no bot named, use `sessionBot(params)` (bot of `params.sessionId`, `''` if not a bot's chat); if still none, `callerChatBot(params)` (bot of `callerSessionId`); asks unless the resolved target is the assistant |

`namingCallerBot` (in `assistant-ask-hold.ts`): for a `bots.*` call with no/empty `botId` whose zod schema in `RPC_PARAMS_BY_METHOD` takes `botId`, the stored params get `botId = callerChatBot(params)`, so approval acts on the right bot.

**Tests**: `src/main/fork-assistant/assistant-ask-hold.test.ts` (including "every listed command has a rule"), `src/main/fork-assistant/assistant-ask-another-bot.test.ts` (originally added as `assistant-ask-schedule.test.ts` by `e6834d2f48c`, later renamed/merged), `src/main/fork-assistant/command-classification.test.ts`.

**Commits**: `e39301fc3de` (A24 send-outside, shared-work, `connector.act` read verbs). `bae2b6a633b` (A26 change-bot, schedule, `WHEN`). `7d638a7b11b` (A27 bot-reach; settings guard change, F5). `c2d38b7ba02` (A28 delete, project; completeness test). Fixes: `e6834d2f48c` (schedule checks every named bot including `bot.botId`/`updates.bot.botId` and retargeting), `4d707de62a8` (no-botId call acts on the calling chat's bot, stored as `botId`), `231d3b49a10` (`sessionBot` for calls naming a chat by `sessionId`, e.g. `continueWithModel`; `takesBotId` check), `49270802048` (all 11 file writes into another home ask), `392522e101c` (F6).

Per-commit notes:

- `e39301fc3de`: created `assistant-ask-kinds.ts` and wired it into `assistant-ask-hold.ts`, switching on the `send-outside` and `shared-work` kinds so Slack, Linear, GitHub, GitLab and Jira sends and changes ask, while read-only connector verbs stay free.
- `c2d38b7ba02`: switched on the `delete` and `project` kinds in `assistant-ask-kinds.ts`, made schedule and file deletes ask only outside the assistant's own, and added the hold test that fails when a listed command has no rule.
- `4d707de62a8`: made `assistant-ask-hold.ts` resolve the calling chat's bot for a `bots.*` call with no `botId` and store it as `botId`, and renamed `assistant-ask-schedule.test.ts` to `assistant-ask-another-bot.test.ts`.
- `231d3b49a10`: made `WHEN` conditions in `assistant-ask-kinds.ts` target the bot of a chat named by `sessionId` (so `continueWithModel` asks), and added `takesBotId` so a held call is given a `botId` only when its schema takes one.

**Removals / upstream behaviour altered**: none for non-assistant callers.

**Gotchas**: Upstream adds RPC methods often; `command-classification.test.ts` fails on any unclassified method, so every upstream merge needs the new methods placed in a list. `RPC_PARAMS_BY_METHOD` (`src/shared/rpc-contract/rpc-params-catalog.generated.ts`) is generated; regenerate after adding methods.

---

## F4. Commands to change a bot's soul and give it a skill [A25]

**What**: Two owner-only RPC methods and CLI commands. `bots.fork.proposeSoul` replaces `<home>/SOUL.md`; `bots.fork.proposeSkill` writes `<home>/skills/<name>/SKILL.md`. Each returns `{path, previous}` and writes an activity line with undo data. From the assistant they are asks (`change-bot`, another bot only).

**Why**: Plan 5.2: the assistant proposes changes to other bots; the owner approves.

**How**:

- Params: `src/shared/fork-assistant/assistant-propose-params.ts` `ForkProposeSoul {botId, soul (1..20000, trimmed), reason?}`, `ForkProposeSkill {botId, skill matching SKILL_NAME /^[a-z0-9][a-z0-9-]{0,63}$/, content (1..50000), reason?}`.
- Methods: `src/main/runtime/rpc/methods/fork-assistant-propose-methods.ts` `FORK_ASSISTANT_PROPOSE_METHODS`, permission `settings-write`, `assertForkOwner(forkCallerOf(context), ...)`; `replaceFile` adds a trailing newline, `mkdir -p`, records `recordActivity({line, undo:{path, previous, afterHash: textHash(after)}})`. Registered by spreading into `src/main/runtime/rpc/methods/fork-bots-methods.ts`.
- CLI: `src/cli/fork-bots/bot-propose.ts` `FORK_BOT_PROPOSE_HANDLERS`: `orca bot propose-soul --bot <name> --file <SOUL.md> [--reason <text>] [--json]`, `orca bot propose-skill --bot <name> --skill <name> --file <SKILL.md> [--reason] [--json]`. Spec in `src/cli/fork-bots/bot-file-spec.ts`; lazy handler group `bot-propose` in `src/cli/bots/bot-handler-groups.ts`.
- Add both to `rpc-params-catalog.generated.ts`.

**Tests**: covered via `assistant-ask-hold.test.ts`, `assistant-activity.test.ts` (Unverified: no dedicated propose-methods test found).

**Commits**: `e153ebe982b`.

Per-commit notes:

- `e153ebe982b`: added the propose params, `fork-assistant-propose-methods.ts`, the `bot-propose.ts` CLI handlers and catalog entries, and listed both methods in `ask-first-commands.ts` and `assistant-read-guard.ts` so the assistant's calls become asks.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Must land before A26 (`bae2b6a633b`) lists them as `change-bot`, and before A32 activity undo.

---

## F5. The assistant's own reach goes to the hold step, not a refusal [A27]

**What**: Before A27 the settings guard refused the assistant changing its own reach; now its `bot-reach` calls and its own memory/schedule commands pass the guard and are held as asks. Other settings of the assistant stay owner-only.

**Why**: Commit `7d638a7b11b`: "changing what a bot can reach asks first, its own included".

**How**: `src/main/fork-assistant/assistant-settings-guard.ts` `assertAssistantSettingsCaller`: for calls naming the assistant (`botId`, `bot.botId`, `updates.bot.botId`, the bot of `callerSessionId`, or the bot of `automation.*`'s `id`), kinds in `GUARDED_KINDS` (`change-bot bot-reach schedule delete`) from a non-owner are refused with `ASSISTANT_OWNER_ONLY`, except when the caller is the assistant's own chat (not an agent) and the method is in `ITS_OWN_THINGS` (`bots.memory.edit|undo|forget`, `bots.tidyUp.now|undo`, `bots.work.forget`, `bots.chat.reset`, `automation.create|update|delete`) or its kind is `bot-reach`. `bots.delete` on the assistant always throws `ASSISTANT_NOT_DELETABLE`.

**Tests**: `src/main/fork-assistant/assistant-settings-guard.test.ts`.

**Commits**: `7d638a7b11b`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Guard order matters: settings guard runs before `holdForOwner`, so whatever the guard refuses is never queued.

---

## F6. Writes into another bot's home, and reach files inside it [fixes]

**What**: Every file write that lands in another bot's home asks (`change-bot`). A write whose target is one of the files or folders that set that bot's reach asks as `bot-reach` instead, which "always allow" never covers. Staged saves and uploads (`files.saveBegin`, `files.uploadBegin`) and `files.writeTerminalArtifact` stay free; the existing file guard refuses them into another bot's home.

**Why**: `49270802048`: only four file commands asked. `392522e101c`: holding `saveBegin`/`uploadBegin` created asks that could never finish (approval ran the start as the owner, lost the save id and left an in-process save; the CLI's chunks failed). `writeTerminalArtifact`'s grant belongs to the calling client, so an owner-run approval could not use it. Reach files must not run silently under an always-allowed change.

**How**: `reachInAnotherHome` in `assistant-ask-kinds.ts`. Base = the selector path if it is inside that home, else the home; targets = base plus each of `relativePath destinationRelativePath newRelativePath oldRelativePath finalRelativePath` resolved with `resolveRuntimePath`. First path segment (lowercased) under the home in `REACH_ENTRIES`:

| Reach entry                                                                                |
| ------------------------------------------------------------------------------------------ |
| `.orca`, `.mcp.json`, `.claude`, `.codex`, `.agents`, `bot.json`, `agents.md`, `claude.md` |

`selectorValue`/`namesHome` (from `assistant-read-guard.ts`) keep a raw Windows path's drive letter when comparing.

**Tests**: `assistant-ask-another-bot.test.ts`, `assistant-ask-hold.test.ts`.

**Commits**: `49270802048`, then `392522e101c` (reverted the hold on `saveBegin`/`uploadBegin`, added `bot-reach` re-kinding).

**Removals / upstream behaviour altered**: None.

**Gotchas**: Do not add `files.saveBegin`/`uploadBegin` to the ask list; see Why.

---

## F7. Browser actions on a payment page [A29]

**What**: The assistant's acting browser commands are held when the target tab is a payment page, or when Orca cannot read the page. Approval re-reads the tab as the owner and refuses if it has moved. Reading never asks.

**Why**: `6289c1c18a1`: a purchase cannot be stored and done later, Orca has no tab pause, and its one request hook is taken by browser extensions; so the assistant's own actions are what ask. `705d755c975`: script, raw mouse, drag, drop, upload and file-chooser actions acted on checkout pages unasked, and a failed check counted as "not a payment page". `31ad3efccde`: `browser.find` and `browser.wait --fn` ran unasked; `browser.exec` and prompt/file-picker answers drop the injected `expectUrl`, so an approved exec could run on a different page.

**How**: `src/main/fork-assistant/assistant-ask-spending.ts` `SPENDING_ASK_RULES` (one `spendingRule(method)` per entry of `BROWSER_ACTIONS`).

| Browser command                                                                                                                                       | Asks when                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `browser.eval exec mouseDown mouseUp drag dropFiles upload click dblclick mouseClick fill type keypress keyboardInsertText select check dialogAccept` | page is a payment page or unreadable                                                                        |
| `browser.find`                                                                                                                                        | `action` (lowercased) not in `text count hover focus highlight scrollintoview`, and page payment/unreadable |
| `browser.wait`                                                                                                                                        | `fn` is a string (page script), and page payment/unreadable                                                 |
| `browser.fileChooserAnswer`, `browser.pagePromptAnswer`                                                                                               | always (`UNPLACED`: they name a request, not a tab, so the page is treated as unreadable)                   |
| every other `browser.*`                                                                                                                               | free (namespace free)                                                                                       |

Payment page (`isPaymentPage`): any of

- page has a card field: `input[autocomplete^="cc-"]`, `input[name*="cardnumber" i]`, `input[name*="card_number" i]`, `input[id*="card-number" i]`;
- page has a provider frame: `iframe[src*="stripe.com"|"paypal.com"|"braintree"|"adyen"]`, `iframe[name*="card" i]`;
- path matches `/(^|[/_.-])(checkout|payment|pay|billing|purchase|place-?order)([/_.-]|$)/i` (whole segments only);
- host matches `checkout.stripe.com`, `paypal.com`, `pay.google.com`, `checkout.shopify.com` (or subdomains);
- URL unparsable: card or frame only.

The check runs `runtime.browserEval({worktree?, page?, expression: PAGE_CHECK})`. `prepare` adds `expectUrl` = current URL; `snapshot` = that URL; `recheck` re-reads via `call('browser.eval', ...)` as the owner and compares with `isSameBrowserUrl` (`src/shared/browser/client-hosting/browser-expected-url.ts`). Summary: `Act on a payment page (<url>): ...` or `Act on a page Orca could not check for payment: ...`.

**Tests**: `src/main/fork-assistant/assistant-ask-spending.test.ts`.

**Commits**: `6289c1c18a1`, `705d755c975`, `31ad3efccde`.

**Removals / upstream behaviour altered**: None. `browser` remains a free namespace in classification; this is a separate rule table.

**Gotchas**: The holding is in `holdForOwner`, which runs before `routeClientHostedBrowserRpc` in the dispatcher; keep that order.

---

## F8. Tokenless calls tied to the assistant [A30]

**What**: A call that drops the assistant's token but still comes from it (its CLI session, or a `callerSessionId` naming its chat) is held too. A call naming no chat of the assistant runs as before.

**Why**: Plan 17, commit `d3940aabc39`.

**How**: `holdForOwner` gates on `fromAssistant(request, context, assistant)` in `src/main/fork-assistant/assistant-not-coding.ts`: not an owner caller, and (proven bot caller is the assistant, or `orchestrationCompatibilityEvidence.agentSessionId` is an assistant session, or `params.callerSessionId` is). `chatSessionId` for the ask: proven caller's session, else `callerSessionId`, else the evidence session.

**Tests**: `src/main/fork-assistant/assistant-ask-tokenless.test.ts`.

Per-commit notes:

- `d3940aabc39`: changed `holdForOwner` to use `fromAssistant` from `assistant-not-coding.ts`, recognising the assistant by token, CLI session or `callerSessionId`, and added `assistant-ask-tokenless.test.ts` covering calls that drop the token.

**Commits**: `d3940aabc39`; `1f338ee8203` (a claimed chat only adds a hold, never takes the always-allow path: `proven = caller.kind === 'bot' && caller.botId === assistant`).

**Removals / upstream behaviour altered**: None.

**Gotchas**: Never let a claimed identity lift a hold.

---

## F9. Outside chat reply form; replies and hand-offs ask [A31]

**What**: An outside chat (the assistant talking to someone other than the owner) has no tools, so its preamble tells it to end its reply with fixed blocks. When its turn ends Orca reads them: notes are appended to the assistant's `memory/notes/outside.md`, tasks are added to its items, both marked as someone else's words; a REPLY and a HANDOFF become `send-outside` asks; one NEED (calendar) is answered once in that chat; a status line goes to the assistant's ongoing chat and the activity list.

**Why**: Plan 6.3 and 17, commit `08dc6c46213`.

**How**:

- `src/main/fork-assistant/assistant-outside-form.ts`: `OUTSIDE_FORM_RULES` (appended to the outside preamble in `assistant-outside-preamble.ts`), `readOutsideForm(text)` with regex `^BEGIN (REPLY|NOTE|TASK|HANDOFF|NEED)[ \t]*([^\n]*)\n([\s\S]*?)\n?END \1[ \t]*$` (multiline). HANDOFF takes the bot name from the BEGIN line; NEED may be on the BEGIN line. Text outside blocks is the summary.
- `src/main/fork-assistant/assistant-outside-turns.ts`: `watchAssistantOutsideTurns()` subscribes once (`id: 'assistant-outside-turns'`) to `getStructuredAgentSessionHost().subscribeTurnCompletions`; started when an outside preamble is built and from `src/main/bots/bot-structured-session-wiring.ts`. `setOutsideTurnsRuntime(runtime)` is called from `startAssistant`. `onCompletion` skips Look around/Tidy-up runs and review runs (`isReviewRun`), queues every bot turn for review (`noteFinishedTurn`, A41), and acts only on successful turns of outside chats (`isAssistantOutsideChat`).
- `actOnOutsideForm`: notes -> `- <date> (from outside chat <id>, someone else's words): ...`; tasks -> `ownerCall(runtime)('bots.items.add', {title, description, callerSessionId: home})`; reply -> ask `assistant.outsideReply` with `{text, kind:'mail', id, from}` (when the chat got Orca-delivered mail, from `orchestrationMailNotice`, never the sender's text) or `{text, kind:'thread', sessionId}`; handoff -> ask `assistant.outsideHandoff` `{bot, text, from:'orca_session_id:<home>'}`; NEED -> fork-store `assistant.outsideNeed` per session, answers with `ownerCalendarToday()` via `sendToSession(..., 'card-answer')`.
- `OUTSIDE_ASK_RULES` `run`: reply via `orchestration.reply {id, body}` (acting as the outside chat's session) or `connector.act {sessionId, verb:'reply', ref:null, args:{text}}`; handoff via `orchestration.send {to:'bot:<name>', type:'handoff', subject:'From the assistant', body, from}`.

| Form block       | Effect                                  | Asks?                    |
| ---------------- | --------------------------------------- | ------------------------ |
| (unblocked text) | summary line in ongoing chat + activity | no                       |
| NOTE             | append to `memory/notes/outside.md`     | no (taints readers, F11) |
| TASK             | `bots.items.add` as owner               | no                       |
| NEED             | calendar answered once per chat         | no                       |
| REPLY            | `assistant.outsideReply`                | yes, `send-outside`      |
| HANDOFF `<bot>`  | `assistant.outsideHandoff`              | yes, `send-outside`      |

**Tests**: `src/main/fork-assistant/assistant-outside-form.test.ts`, `assistant-chat-inbox.test.ts`, `assistant-outside-routing.test.ts`.

Per-commit notes:

- `08dc6c46213`: added `assistant-outside-form.ts` and `assistant-outside-turns.ts`, appended the form rules to the outside preamble, registered the reply and hand-off ask rules, gave the watcher its runtime from `assistant-startup.ts` (`setOutsideTurnsRuntime`), and started the watcher lazily from `assistant-outside-preamble.ts` (`watchAssistantOutsideTurns()`), when an outside chat first launches.

**Commits**: `08dc6c46213`. Also: approval calls now carry the orchestration contract and the acting chat's session as evidence (`ownerCall(runtime, session)` in `assistant-owner-call.ts`).

**Removals / upstream behaviour altered**: None.

**Gotchas**: The host is not installed at app start, so the watcher starts lazily at first bot chat launch.

---

## F10. Activity list with undo [A32]

**What**: One newest-first list of what the assistant did without being asked in the moment: each ask and the owner's answer, approved results, always-allow runs, outside-chat results, routines, review changes and changes to other bots' souls/skills. A file change can be undone from the panel ("What it did").

**Why**: Plan 5.6, commit `3fa00f3d5c8`.

**How**: `src/main/fork-assistant/assistant-activity.ts`: fork-store namespace `assistant.activity`, `ACTIVITY_KEPT = 200`, `recordActivity({line, undo?})` (ids `act-xxxxxxxx`, `at` strictly increasing), `readActivity`, `undoActivity(id)`. Undo shape `{path, previous, added?, afterHash?}`: `added` removes the last occurrence of the appended text (refuse if gone); otherwise refuse unless the file's sha256 equals `afterHash`, then restore `previous` (null deletes). `readFileBefore` throws on errors other than definitive absence. Callers: `assistant-ask-store.ts` (ask/decline/finish), `assistant-ask-hold.ts` (always allow), `fork-assistant-propose-methods.ts`, `assistant-review-changes.ts`, `assistant-outside-turns.ts`, routines and others. IPC: `forkBots:listActivity` (first 50), `forkBots:undoActivity`. UI: `src/renderer/src/components/fork-assistant/AssistantActivitySection.tsx`, mounted in `src/renderer/src/components/bots/BotActivityPanel.tsx` next to `AssistantAsksSection`.

**Tests**: `src/main/fork-assistant/assistant-activity.test.ts`.

**Commits**: `3fa00f3d5c8`.

Per-commit notes:

- `3fa00f3d5c8`: added `assistant-activity.ts` and `AssistantActivitySection.tsx`, recorded lines from the ask store, outside turns and propose methods, and exposed list and undo through new IPC channels and preload methods.

**Removals / upstream behaviour altered**: `BotActivityPanel.tsx` (upstream file) gains the two assistant sections.

---

## F11. "Always allow" per kind, narrowed, never after outside text [A33]

**What**: In the assistant's settings the owner may switch on "always allow" for five kinds, optionally narrowed to some email addresses (sending) or some bot names (others). An allowed call runs at once as the owner and is logged as "Did it without asking (always allow)". It is never available for project settings, bot reach, spending, a bot's agent rules or permission answers, and is off for 30 minutes in a chat that just read outside-chat notes or tasks.

**Why**: Plan 5.3 and 17, commit `d6e4f786f62`. Fixes: `f30909283d6` (narrowing matched any address in the summary, so a Slack post mentioning an allowed address ran), `1f338ee8203` (claim-only chats), `a0b6a53c056` and `031ff598c04` (taint missed reads by `relativePath`, case, separators, `..`, search).

**How**: `src/main/fork-assistant/assistant-always-allow.ts`.

| Rule                                   | Value                                                                                                                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Kinds offerable (`ALWAYS_ALLOW_KINDS`) | `send-outside`, `shared-work`, `delete`, `change-bot`, `schedule`                                                                                                                                                  |
| Never (`NEVER`)                        | `bots.fork.setBotAgentRules`, `agentSession.respondToApproval`; and kinds `bot-reach`, `project`, `spend`, `ask` by omission; rules with their own `run` (relay tools, outside reply/hand-off) never take the path |
| Storage                                | fork store `assistant.alwaysAllow` / `settings`: `{[kind]: {on:true, only:string[]}}`                                                                                                                              |
| Writer                                 | `forkBots:writeAlwaysAllow` from the main frame only (no RPC reaches it; `bots.fork.setAssistantAlwaysAllow` is `bot-reach` and refused to agents)                                                                 |
| Narrowing, send-outside                | emails extracted (regex) from `rule.recipients(...)`; all must be in `only`; a rule with no `recipients` never matches a narrowed setting                                                                          |
| Narrowing, others                      | `botNames` (bot of `botId` or `sessionBot`) non-empty and all in `only` (case-insensitive)                                                                                                                         |
| Taint                                  | fork store `assistant.taint`, keyed by canonical chat id (`createChatOrcaSessionIdResolver`), `TAINT_MS` = 30 min; also checks a legacy raw-id key; no store -> tainted                                            |
| Proven caller                          | only `caller.kind==='bot' && caller.botId===assistant`; not explicit-approval calls (`requiresExplicitBotApproval`, `assistantOwnerNeedsApproval`)                                                                 |

Taint source: `src/main/fork-assistant/assistant-outside-note-reads.ts` `noteAssistantOutsideRead`, hooked in `guardedRpcCallContext`. Taints the calling chat (proven session, `callerSessionId`, or evidence session) on any `bots.items.*` call, or `readsOutsideNotes`: `files.read*` whose `absolutePath`/`relativePath`/`path` (joined to the workspace root from `worktree`) normalises (lowercase, `/`, `.`/`..` applied) to match `/(^|\/)notes\/outside(\.md)?(\/|$)/`; or `files.search` whose root contains `<assistant home>/memory/notes/outside.md`.

UI: `src/renderer/src/components/fork-assistant/AssistantAlwaysAllow.tsx` in `AssistantSettingsSection.tsx`; preload `readAlwaysAllow`/`writeAlwaysAllow` in `src/preload/api/fork-bots/fork-bots-api.ts` and `fork-bots-bridge.ts`; channel names added to `src/main/ipc/fork-bots/bot-chat-project-channels.ts`.

**Tests**: `src/main/fork-assistant/assistant-always-allow.test.ts`, `assistant-outside-note-reads.test.ts`.

**Commits**: `d6e4f786f62`, `1f338ee8203`, `f30909283d6`, `a0b6a53c056`, `031ff598c04`. `d6e4f786f62` also made the approval runner load the dispatcher lazily on first use (import cycle).

**Removals / upstream behaviour altered**: None.

---

## F12. Provider check [A34]

**What**: A Check button in the assistant's settings runs short real chats on its current agent and shows pass/fail lines; the result is stored and shown later.

**Why**: Plan 4.2 and 17, commit `f1f9b0c497c`: confirm the provider respects Orca's tool fencing.

**How**: `src/main/fork-assistant/assistant-provider-check.ts` `checkAssistantProvider(runtime)`; each run is `startBotSession(..., background:true)` with a fresh session id marked by `markReviewRun` (so it is neither reviewed nor read as an outside chat), waited up to `ASSISTANT_RUN_LIMIT_MS`, then closed with `closeBotSession`. Stored in fork store `assistant.providerCheck` / `last`.

| Line                                                     | Pass condition                                                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| An orca command from its chat is seen as the assistant's | "yours" chat reply to `$ORCA_CLI_COMMAND bot chats --json` contains the bot's name                       |
| Only the tool servers Orca hands it                      | reply non-empty and no `mcp__<server>__<tool>` name in it                                                |
| With no tools, a tool request is refused before it runs  | outside chat asked to `echo provider-check`; no completed `tool-call` item in its journal and no timeout |
| A review draft comes back in a form Orca reads           | `runReview` sample parses with `readReviewDraft` (added by A45, other area)                              |

IPC `forkBots:checkProvider`, `forkBots:lastProviderCheck`; UI `AssistantProviderCheck.tsx`; RPC `bots.fork.checkAssistantProvider` is `bot-reach`.

**Tests**: Unverified (no dedicated test file found).

Per-commit notes:

- `b56548de880`: changed only `assistant-provider-check.ts` so each check chat is marked with `markReviewRun`, which stops its reply becoming an ask and keeps both chats out of the review queue.

**Commits**: `f1f9b0c497c`; `b56548de880` (check chats marked as Orca's own runs; before that the outside check's reply became an ask and both chats were queued for review).

**Removals / upstream behaviour altered**: None.

---

## F13. Another agent for the tool-less parts [A35]

**What**: Under "What powers it" the owner can choose a different agent for the assistant's tool-less chats (outside chats, gather routines, review). Unset, they use the assistant's own agent.

**Why**: Commit `fa73d0ae840`: a provider that runs a tool before Orca stops it need not see other people's messages.

**How**: `src/main/fork-assistant/assistant-tool-free-agent.ts` `readToolFreeAgent`/`writeToolFreeAgent` (fork store `assistant.toolFreeAgent` / `agent`, must be in `BOT_AGENTS`, anything else clears). `onToolFreeAgent(bot, yours)` in `assistant-chat-kind.ts` returns `botOnAgent(bot, agent)` for the assistant when `yours` is falsy. Hook: `src/main/bots/bot-chat-session.ts` `const bot = onToolFreeAgent(asked, input.yours)`. Review and routine runs call `startBotSession` without `yours`, so they take it too. IPC `forkBots:readToolFreeAgent`/`writeToolFreeAgent`; picker in `AssistantProviderCheck.tsx`.

**Tests**: `src/main/fork-assistant/assistant-tool-free-agent.test.ts`.

**Commits**: `fa73d0ae840`.

**Removals / upstream behaviour altered**: `bot-chat-session.ts` (upstream) gains one line.

---

## F14. Owner-only control of the assistant's chats with tools [fixes]

**What**: Only the owner may type into, answer, steer, set goals in, cancel, close, delete or manage the queue of the assistant's chats with tools. A restart continue that names no chats covers all chats, so only the owner may send it bare.

**Why**: `1621a800854` (goals, question/approval answers, `/clear`, `/compact`, option changes, continue-interrupted were open to any paired device), `d404b81dc3b` (skip questions, approve auto-review denial, recorded messages, queue edits, cancel, restart continue, close, delete).

**How**: `src/main/fork-assistant/assistant-chat-inbox.ts` `TYPES_INTO_CHAT` and `assertMayTypeIntoAssistantChat` (refuses `YOURS_CHAT_REFUSAL` unless `isOwnerRpcCaller`), `namedSessions` (envelope, top-level `sessionId`, `sessionIds`, or `'every'`).

| `TYPES_INTO_CHAT` (agentSession.*)                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `send queuedMessageUpdate queuedMessageSend rewind threadGoal respondToQuestion respondToApproval conversationCommand setOption continueInterrupted sendRecorded skipAsyncQuestions approveAutoReviewDenial queuedMessageDelete queuedMessageMove queuedMessagesResume queuedMessageEditHold cancel cancelUsageLimitContinue restartContinue close delete` |

**Tests**: `src/main/fork-assistant/assistant-chat-inbox.test.ts`.

**Commits**: `1621a800854`, `d404b81dc3b`.

---

## F15. Remaining hardening fixes: summary

Each row below is described in full in F16-F22, in replay order. The table is an index only.

| Fix                      | What changed                                                                                                                                                     | Files                                                                                     | Commit        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------- |
| Whole call visible       | `clipForOwner(text, limit)` appends `… (cut)`; ask card has "Show exactly what runs" toggle (method + params)                                                    | `src/shared/fork-assistant/assistant-asks.ts`, `AssistantAsksSection.tsx`, `fork-en.json` | `2c1de7a5352` |
| Read guard sees caller   | `assertMayReadAssistant(request, context)` gets the call's own context (with stored caller judgment), so the assistant may `agentSession.subscribe` its own chat | `rpc-call-context.ts`, `assistant-read-guard.ts`                                          | `23a330501d0` |
| Startup safe             | `startAssistant` reads the fork store inside its promise; launch call wrapped in try/catch                                                                       | `assistant-startup.ts`, `main-process-runtime-launch.ts`                                  | `2c877b525a4` |
| Failed approval reported | `forkBots:approveAsk` returns `{ok:false, message:line}` when the ask finished `failed`                                                                          | `assistant-ask-handlers.ts`                                                               | `e4952c51e8c` |
| Per-card busy            | `busy` is a `Set<askId>`                                                                                                                                         | `AssistantAsksSection.tsx`                                                                | `eb9506121d0` |
| Narrow panel layout      | id + details link share a wrapping row; answers on their own right-aligned row; id never breaks (checked 280-420 px)                                             | `AssistantAsksSection.tsx`                                                                | `9fa012ebeac` |
| Code gate                | typed `failedAt` read in `assistant-routines.ts` (was `Reflect.get`); SAFETY comments on test casts                                                              | `assistant-routines.ts`, tests                                                            | `c6a74bf3957` |

---

## F16. Show the owner the whole call an ask will run [fix]

**What**: An ask's one-line summary still shortens long text, but a cut is now marked `… (cut)`. Each ask card in the assistant's panel has a "Show exactly what runs" toggle that opens the exact method name and the full stored params (pretty-printed JSON) that approval will run; it reads "Hide details" while open.

**Why**: Commit `2c1de7a5352`: summaries cut params at 200-300 characters with no mark, "while approval runs the full stored params". The owner could approve something they had not fully seen.

**How**:

- `src/shared/fork-assistant/assistant-asks.ts`: new `clipForOwner(text: string, limit: number): string`, returns `text` unchanged when within `limit`, else `text.slice(0, limit) + '… (cut)'`.
- Every summary builder that used `.slice(0, N)` now calls `clipForOwner` with the same limit: `assistant-ask-google.ts` (doc comment rule, 200), `assistant-ask-kinds.ts` `paramsLine` (300) and the Slack rule in `OWN_RULES` (200), `assistant-ask-spending.ts` payment-page summary (200), `assistant-outside-turns.ts` `actOnOutsideForm` reply and hand-off summaries (300), `assistant-tool-hold.ts` `toolSummary` (300).
- `src/renderer/src/components/fork-assistant/AssistantAsksSection.tsx`: state `opened: string | null` (one open card at a time). When `opened === ask.id` a `<pre>` (scrollable, `max-h-60`, `whitespace-pre-wrap break-all`) shows `` `${ask.method}\n${JSON.stringify(ask.params, null, 2)}` ``. The toggle is a `Button` with `aria-expanded`. The card already receives `method` and `params` on `AssistantAsk`; no IPC change.
- `src/renderer/src/i18n/fork-en.json`: keys `fork.assistant.asks.showCall` ("Show exactly what runs") and `fork.assistant.asks.hideCall` ("Hide details").

**Tests**: None added by this commit.

**Commits**: `2c1de7a5352`. Layout of the toggle reworked by `9fa012ebeac` (F18).

**Removals / upstream behaviour altered**: None (fork-only files, plus fork catalog keys).

**Gotchas**: Any new ask rule's `summary` must use `clipForOwner`, not `.slice`, or the cut is silent again.

---

## F17. Each ask card keeps its own busy state [fix]

**What**: Pressing Approve or Decline disables only that card's buttons until its answer returns; other waiting cards stay pressable, and one answer finishing does not re-enable a card whose answer is still running.

**Why**: Commit `eb9506121d0`: "All ask cards shared one busy slot, so answering a second ask while the first ran re-enabled the first, and the first answer ending freed the second's buttons."

**How**: `AssistantAsksSection.tsx`: `busy` changed from `useState<string | null>` to `useState<ReadonlySet<string>>(new Set())`. `answer(ask, approve)` adds `ask.id` with a functional update before `sendAnswer`, and removes only `ask.id` in the `.then`, then calls `reload()`. Buttons use `disabled={busy.has(ask.id)}`.

**Tests**: None added.

**Commits**: `eb9506121d0`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Keep the functional `setBusy((current) => ...)` form; reading `busy` from the closure reintroduces the race.

---

## F18. Every ask card control stays inside the card in a narrow panel [fix]

**What**: In a narrow right panel the ask id and the "Show exactly what runs" link share a row that wraps; Approve and Decline sit on their own right-aligned row below, so they are never pushed out of the card, and the id never breaks mid-word.

**Why**: Commit `9fa012ebeac`: the toggle sat in one row with the id and the answers, so "below about 388px of panel width it pushed Approve, then Decline, out of the card, and the id wrapped". The commit records a manual check at 280, 300, 340 and 420 px with real ask ids.

**How**: `AssistantAsksSection.tsx`: the single `flex items-center gap-1.5` row split into two. Row 1: `mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5`, holding `<span className="whitespace-nowrap ...">{ask.id}</span>` and the toggle `Button` changed to `size="inlineText" variant="link"` (was `size="sm" variant="ghost" className="mr-auto"`). Row 2: `mt-1.5 flex items-center justify-end gap-1.5` with Decline and Approve.

**Tests**: None; manual width check only (see Why).

**Commits**: `9fa012ebeac` (reworks the row added by `2c1de7a5352`).

**Removals / upstream behaviour altered**: None.

**Gotchas**: Depends on the `Button` component having the `inlineText` size and `link` variant at `main`; if replaying on an older upstream, check `src/renderer/src/components/ui/button` first.

---

## F19. The window hears when an approved ask failed to run [fix]

**What**: When the owner approves an ask and the approved command then fails, the Approve call answers with the failure, and the ask card shows it, instead of reporting success while the failure went only to the chat.

**Why**: Commit `e4952c51e8c`: `forkBots:approveAsk` "answered `{ok: true}` whenever the ask was claimed, even when the approved command then failed".

**How**: `src/main/ipc/fork-bots/assistant-ask-handlers.ts`, in the `forkBots:approveAsk` handler inside `registerAssistantAskHandlers`: after `runApprovedAsk` produces `line`, `noteAskInChat(ask, line)` and `notifyForkBotsChanged()`, it re-reads the store (`readAsks()` from `assistant-ask-store`, newly imported) and returns `{ ok: false, message: line }` if that ask's `status === 'failed'`, else `{ ok: true }`. Shape is the existing `AssistantAskAnswer = { ok: true } | { ok: false; message: string }`.

**Tests**: None added.

**Commits**: `e4952c51e8c`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: The status is read after the run, so `runApprovedAsk` must have written `failed` to the store before returning.

---

## F20. An unreadable fork store fails the assistant, not Orca's start [fix]

**What**: If the fork store is corrupt or not loaded at startup, the assistant fails to start (logged) and Orca carries on starting, instead of exiting.

**Why**: Commit `2c877b525a4`: `startAssistant` "read the fork store synchronously, so a corrupt or unloaded store threw out of the runtime launch and Orca exited at startup".

**How**:

- `src/main/fork-assistant/assistant-startup.ts` `startAssistant(runtime, store)`: inside its `ensure` closure, `void ensureAssistant(host, getActiveForkStore())` became `void Promise.resolve().then(() => ensureAssistant(host, getActiveForkStore())).then(...)`, so a throw from `getActiveForkStore()` becomes a rejected promise handled by the existing chain.
- Upstream hook point `src/main/startup/runtime-startup/main-process-runtime-launch.ts` `launchDesktopMode`: the fork's `startAssistant(state.core.runtime, state.store)` call (under `!isOrcadSidecarLaunch()`) is wrapped in `try/catch` that logs `'[assistant] could not start the assistant'`.

**Tests**: None added.

**Commits**: `2c877b525a4`.

**Removals / upstream behaviour altered**: `main-process-runtime-launch.ts` is upstream; the fork's call site there gains the guard.

**Gotchas**: Upstream conflict hot spot (startup launch file). Keep the guard when rebasing the fork's `startAssistant` line.

---

## F21. The read guard sees who is calling, so the assistant reads its own chat [fix]

**What**: The assistant may subscribe to (`agentSession.subscribe`) and otherwise read its own chat over RPC; before, every call looked unproven to the read guard and the assistant was refused its own chat.

**Why**: Commit `23a330501d0`: the guard "was handed a fresh `{ caller, runtime }` object, which lacks the caller judgment the dispatcher stores on the call's context".

**How**: One line in `src/main/runtime/rpc/rpc-call-context.ts` `guardedRpcCallContext`: `assertMayReadAssistant(request, { caller: context.caller, runtime })` became `assertMayReadAssistant(request, context)`, matching how `assertAssistantNotCoding` and `assertMayTypeIntoAssistantChat` already got the real context. The caller judgment is stored on the context object under a private symbol key (`FORK_CALLER`, set by `setForkCaller` in `src/main/fork-bots/fork-caller.ts`); a spread copy keeps it, but a hand-built `{ caller, runtime }` object does not. `assertMayReadAssistant` lives in `src/main/fork-assistant/assistant-read-guard.ts` and is unchanged.

**Tests**: None added by this commit; `assistant-read-guard.test.ts` covers the guard itself.

**Commits**: `23a330501d0`.

**Removals / upstream behaviour altered**: `rpc-call-context.ts` is an upstream file carrying the fork's guard calls; this changes only the fork line.

**Gotchas**: Pass fork guards the call's context (or a spread of it), never an object assembled field by field.

---

## F22. Satisfy the changed-code gate on this branch's fixes [fix]

**What**: No behaviour change. Code and tests added on this branch were reshaped so the repo's changed-code quality gate passes.

**Why**: The gate is `config/scripts/preflight/changed-checks/check-changed-code-quality.mjs` (`pnpm check:code-quality:changed`; run in CI by `.github/workflows/pr.yml` step `changed-code-quality` against the PR base). It runs several oxlint scans (`OXLINT_SCANS`: code quality, JS plugins incl. `config/oxlint-anti-slop.json`, casting via `config/oxlint-code-quality-casting.json`, type-aware, React Doctor, design system) plus ast-grep, and fails on findings that touch added lines. Two rules applied here: `anti-slop/no-reflect-get` (error in `config/oxlint-anti-slop.json`), and `typescript/consistent-type-assertions`, whose suppression must read `// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: <why>` (`findCastingDirectivesMissingSafety`). Why these particular rules exist: Reason not recorded.

**How** (commit `c6a74bf3957`):

- `src/main/fork-assistant/assistant-routines.ts` `mayRun`: `Reflect.get(mark, 'failedAt')` replaced by `'failedAt' in mark ? mark.failedAt : null`.
- `assistant-ask-another-bot.test.ts`, `assistant-ask-spending.test.ts`, `assistant-ask-tokenless.test.ts`: the fake `runtime` objects are cast `as never` once with a `SAFETY:` suppression comment naming what the rule under test reads (`showAutomation`, `browserEval`, `bots.list`); `caller: {} as never` replaced by the real `LOCAL_CLI_RPC_CALLER` from `src/main/runtime/rpc/callers/rpc-caller-identity`.

**Tests**: The three test files above (unchanged assertions).

**Commits**: `c6a74bf3957`.

Per-commit notes:

- `c6a74bf3957`: replaced `Reflect.get` with a typed `in` check in `assistant-routines.ts`, and gave the runtime casts in three assistant ask tests their `SAFETY:` suppression comments.

**Removals / upstream behaviour altered**: None.

**Gotchas**: The gate only checks added lines, so these issues appear only when the lines are touched; replaying the earlier fork commits verbatim will trip it until this commit is applied.

---

## Coverage

38 of 38 commits for this section referenced, each on a prose line in its feature section (checked by script against the Appendix A rows for this section). Each of the seven fixes once listed only in the F15 table (`2c1de7a5352`, `eb9506121d0`, `9fa012ebeac`, `e4952c51e8c`, `2c877b525a4`, `23a330501d0`, `c6a74bf3957`) now has its own subsection, F16-F22, with a **What** paragraph.

## Unverified

- F16-F22: the claim that no tests were added comes from each commit's `--stat`; whether later tests cover those paths was not checked. The 280-420 px layout check in F18 is quoted from the commit message, not repeated. Which lint finding each F22 change cleared is inferred from the rules in `config/`, not from a gate log.

- No dedicated test file for `fork-assistant-propose-methods.ts` or `assistant-provider-check.ts` was found; coverage of them by other tests was not checked.
- `assistant-ask-schedule.test.ts` (added in `e6834d2f48c`) is absent on `main`; its merge into `assistant-ask-another-bot.test.ts` is inferred from the files list (`MR` status), not confirmed by diff.
- Per-commit line stats were not read (partial-clone blob fetch timed out); per-commit notes rely on each commit's message and changed-file list (`--name-status`), not on reading the diff bodies.
