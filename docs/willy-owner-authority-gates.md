# Willy's Orca authorization inventory

This inventory places all 256 [baseline ask-first commands](../src/main/fork-assistant/ask-first-commands.ts) into one group each. The [ordinary-operation catalog](../src/main/fork-assistant/willy-ordinary-catalog.ts), its [argument checks](../src/main/fork-assistant/willy-ordinary-operations.ts) and the [existing typed business routes](../src/main/fork-assistant/willy-business-routes.ts) define the applicable variants. The normal RPC schemas still validate every operation.

Within an admitted group, verified local Willy can use the eligible call without a duplicate Orca approval. A method listed with a named grant has a supported recipient scope, which can be narrower than the direct operation. Ordinary bots and remote, paired, network, phone or unproven callers retain their existing access and holds. Successful admission still requires the handler's resource and provider permissions.

The [dispatcher](../src/main/runtime/rpc/rpc-call-context.ts) and [audit](../src/main/fork-assistant/willy-owner-authority.ts) carry the real actor and root request. The [effect guard](../src/main/fork-assistant/willy-effect-context.ts) rechecks authority at integrated write and network boundaries. A handler result does not establish the eventual outcome of a detached job. Revocation cannot undo an effect the provider has already received.

Verified authority starts in [Willy's Home, a personal chat, or a verified local item comment](willy-owner-authority.md). A bot-mail tab can recover ordinary tools and the scoped reply to its original sender. Its mail context confers no authority or grants. The authenticated owner-phone cue is a read-only boolean for actionable desktop reviews and excludes protected rows whose exact proposal the desktop cannot show.

## Baseline commands

### Registered external handler (82)

- `google.gmail.send`, `google.calendar.update`, `google.calendar.respond`, `connector.reply`, `connector.react`
- `connector.slackMirror.post`, `linear.issueAddComment`, `linear.commentEdit`, `github.addIssueComment`, `github.addPRReviewComment`
- `github.addPRReviewCommentReply`, `github.setPRCommentReaction`, `github.project.addIssueCommentBySlug`, `github.project.updateIssueCommentBySlug`, `gitlab.addIssueComment`
- `gitlab.addMRComment`, `gitlab.addMRInlineComment`, `bots.share.publish`, `skills.share`, `github.mergePR`
- `github.setPRAutoMerge`, `github.requestPRReviewers`, `github.removePRReviewers`, `github.updatePR`, `github.updatePRState`
- `github.updatePRTitle`, `github.markPRReadyForReview`, `github.markPRDraft`, `github.createIssue`, `github.updateIssue`
- `github.project.updateIssueBySlug`, `github.project.updateIssueTypeBySlug`, `github.project.updateItemField`, `github.project.clearItemField`, `github.project.updatePullRequestBySlug`
- `gitlab.mergeMR`, `gitlab.updateMR`, `gitlab.updateMRReviewers`, `gitlab.updateMRState`, `gitlab.createIssue`
- `gitlab.updateIssue`, `linear.createIssue`, `linear.updateIssue`, `linear.saveIssue`, `linear.createProject`
- `linear.issueCreate`, `linear.issueSetState`, `linear.issueUpdateTask`, `linear.issueRelationWrite`, `linear.issueAttachLink`
- `github.resolveReviewThread`, `gitlab.resolveMRDiscussion`, `jira.createIssue`, `jira.updateIssue`, `git.push`
- `webhooks.delete`, `linear.commentDelete`, `github.project.deleteIssueCommentBySlug`, `bots.avatar.slackIcon.upload`, `bots.share.prepare`
- `bots.share.stop`, `bots.composio.remove`, `bots.composio.disconnect`, `bots.slack.forgetGrant`, `bots.slack.setPostAs`
- `bots.slack.remove`, `bots.github.setDefaultBot`, `bots.github.unlink`, `bots.linear.setDefaultBot`, `bots.linear.unlink`
- `google.default.set`, `google.disconnect`, `skills.install`, `skills.installBundle`, `linear.disconnect`
- `jira.disconnect`, `bitbucket.disconnect`, `orcaAccount.selectOrg`, `webhooks.pause`, `webhooks.rotate`
- `projectHostSetup.clone`, `repo.clone`

### Registered external handler with a named grant (14)

- `google.calendar.create`, `google.drive.share`, `google.docs.comment`, `connector.act`, `linear.addIssueComment`
- `jira.addIssueComment`, `artifacts.publish`, `artifacts.share`, `artifacts.unshare`, `google.calendar.delete`
- `artifacts.delete`, `github.uploadAttachment`, `bots.composio.removeKey`, `orcaAccount.signOut`

### Provider or integration with an existing typed path with a named grant (14)

- `webhooks.call`, `bots.tools.signIn.start`, `bots.composio.connect`, `bots.composio.startSetup`, `bots.composio.setup`
- `bots.slack.setUpApp`, `bots.slack.adoptApp`, `bots.connect.start`, `google.signIn.start`, `mcpServers.signIn.start`
- `plugins.consent`, `linear.selectWorkspace`, `jira.selectSite`, `orcaAccount.signIn.start`

### Registered local handler (50)

- `bots.delete`, `bots.work.forget`, `aiVault.deleteSession`, `skills.delete`, `worktree.rm`
- `worktree.forceDeleteBranch`, `repo.rm`, `bots.fork.setBotClaudePlugin`, `bots.fork.setBotCodexPlugins`, `bots.fork.setBotMemorySharing`
- `bots.fork.setBotMemoryAgents`, `bots.tidyUp.undo`, `bots.lookAround.set`, `bots.chat.reset`, `bots.import.done`
- `files.rename`, `files.writeBase64`, `files.writeBase64Chunk`, `files.copy`, `files.commitUpload`
- `files.replaceWithUpload`, `bots.tools.add`, `bots.tools.update`, `bots.tools.remove`, `bots.tools.setHostMcpServers`
- `bots.connector.offer`, `mcpServers.add`, `mcpServers.update`, `mcpServers.remove`, `mcpServers.setAgentEnabled`
- `mcpServers.setWorkspaces`, `mcpServers.setSharedProcess`, `mcpServers.signOut`, `skills.removeInstall`, `skills.commitUpload`
- `skills.autoUpdateBundledOrca`, `plugins.uninstall`, `plugins.setSystemEnabled`, `automation.create`, `bots.fork.setProjectMemorySharing`
- `project.update`, `projectGroup.create`, `projectGroup.updateMany`, `projectGroup.moveProject`, `projectGroup.importNested`
- `projectHostSetup.create`, `projectHostSetup.update`, `projectHostSetup.setupExistingFolder`, `repo.add`, `repo.create`

### Registered local handler with a named grant (22)

- `automation.delete`, `bots.memory.forget`, `agentSession.delete`, `files.delete`, `folderWorkspace.delete`
- `projectGroup.delete`, `projectHostSetup.delete`, `bots.memory.edit`, `bots.memory.undo`, `files.write`
- `files.writeIfUnchanged`, `files.createFile`, `files.createDir`, `files.createDirNoClobber`, `plugins.setEnabled`
- `automation.update`, `projectGroup.update`, `repo.update`, `repo.setBaseRef`
- `bots.tidyUp.now`, `bots.composio.add`, `bots.composio.declineKey`

### Existing local business path (19)

- `bots.groups.delete`, `bots.create`, `bots.avatar.upload`, `bots.groups.create`, `bots.groups.update`
- `bots.groups.reorder`, `bots.fork.setBotAgentRules`, `bots.fork.setBotReportsTo`, `bots.fork.rewindChat`, `bots.fork.assistantSettings`
- `bots.fork.setAssistantLimits`, `bots.fork.setAssistantRoutines`, `bots.fork.setAssistantFollowUps`, `bots.fork.checkAssistantProvider`, `bots.fork.reviewAssistantChatsNow`
- `bots.fork.setProjectBots`, `bots.fork.setProjectInstructions`, `bots.fork.setProjectLeader`, `bots.fork.setProjectReportsTo`

### Protected decision or owner provenance (13)

- `bots.takeOver`, `bots.fork.handoffChat`, `agentSession.respondToApproval`, `agentSession.respondToQuestion`, `bots.fork.setAssistantAlwaysAllow`
- `bots.fork.setAssistantToolFreeAgent`, `bots.access.decide`, `bots.access.redeem`, `bots.googleSetup.answer`, `google.bot.connected`
- `pairedServerAsks.allow`, `pairedServerAsks.disallow`, `pairedServerAsks.decide`

### Existing local business path with a named grant (10)

- `bots.update`, `bots.fork.setBotSkill`, `bots.fork.proposeSkill`, `bots.fork.continueWithModel`, `bots.fork.switchChatModel`
- `bots.fork.finishChat`, `bots.fork.unarchiveChat`, `bots.fork.setBotProject`, `bots.fork.approveProjectJoin`, `repo.setHidden`

### SOUL proposal only, with final-version approval (1)

- `bots.fork.proposeSoul`

### Sensitive input or raw connector output stays on the trusted path (12)

- `bots.tools.connect`, `bots.tools.finishSignIn`, `bots.composio.setKey`, `bots.slack.saveGrant`, `bots.googleSetup.start`
- `bots.googleSetup.write`, `bots.googleSetup.importHostKey`, `google.client.import`, `mcpServers.connect`, `linear.connect`
- `jira.connect`, `bitbucket.connect`

### Bound provider continuation or protected manual return (5)

- `bots.tools.signIn.finish`, `bots.connect.redeem`, `google.finishSignIn`, `mcpServers.signIn.finish`, `orcaAccount.signIn.complete`

### Trust, borrowed account authority, bundled changes, or another host (12)

- `bots.composio.setUpEvents`, `bots.composio.eventsByHand`, `bots.slack.handOff`, `google.bot.set`, `mcpServers.copy`
- `mcpServers.move`, `mcpServers.agentFiles.allow`, `plugins.install`, `plugins.update`, `bots.fork.setProjectComputer`
- `bots.fork.setDefaultComputer`, `repo.addRemote`

### Registered settings handler with a named grant (1)

- `settings.update`

### Registered settings handler (1)

- `settings.mutateAgentLaunch`

## Conditions and additional gates

Trusted desktop-composer bare confirmations use the legacy shared path under its existing taint checks. They carry no verified request or delegation authority. After an outside read, each standalone verified message opens a clean provider context. If a turn is running, the message waits for it to finish. The visible Orca journal stays in the same chat.

| Boundary                                     | Behavior and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SOUL and restored versions                   | [SOUL approval](../src/main/fork-assistant/assistant-soul-approval.ts) ties Justin's decision to the exact final text and active prior state. The editor shows approved text separately from a disk draft and requires an explicit approval on the bot's host. Approved text is the launch and roster source. Missing approval blocks the affected launch. Generic file writes, Always Allow, retry, and Undo cannot activate an unapproved version. A grant cannot target Willy's SOUL. [Delivery tests](../src/main/fork-assistant/willy-owner-delivery.test.ts) cover verified chat, item-comment and worker delivery and final approval.                                                                                                                                                                                |
| Settings, repositories, groups and schedules | [Argument checks](../src/main/fork-assistant/willy-ordinary-operations.ts) retain protections for role, environment, trust, launch overrides, project hooks, automated input and other hosts. Exact settings, local repository mutation, expired grants and protected call variants are covered by the [dispatcher fixtures](../src/main/fork-assistant/willy-ordinary-delivery.test.ts). A queued automation or worktree action may complete after handler return. Tests do not exhaust all queue branches.                                                                                                                                                                                                                                                                                                                |
| External writes                              | GitHub, GitLab, git, Jira, Linear, Google, Slack, webhooks, artifacts and publishing use their existing accounts and validated targets. Representative tests cover [GitHub](../src/main/fork-assistant/willy-ordinary-delivery.test.ts), [Google](../src/main/fork-assistant/willy-google-delivery.test.ts), [Slack](../src/main/fork-assistant/willy-slack-delivery.test.ts), [webhooks](../src/main/fork-assistant/willy-webhook-delivery.test.ts), [artifacts](../src/main/fork-assistant/willy-artifact-delivery.test.ts) and [account selection](../src/main/fork-assistant/willy-account-selection-delivery.test.ts). Group membership shows dispatch coverage. Tests do not cover every command or local/remote execution variant. A git subprocess or a remote mutation already sent may continue after revocation. |
| Tools and plugins                            | Verified tool URL edits require HTTPS and no custom headers or credentials. Installed plugin switches retain consent records. Consent uses the prior fingerprint-bound path. Plugin package install and update retain their separate activation workflow. [Opaque tool relay calls](../src/main/fork-assistant/assistant-tool-hold.ts) retain their own approval rules because their effective account, action or target may not be known at admission. Entitlement, launcher and credential changes stay separate.                                                                                                                                                                                                                                                                                                         |
| Google defaults and disconnect               | The caller must already be allowed to use the selected account. Local disconnect needs an explicit account. Revoking the provider's grant still uses the existing route. Standard Gmail, Calendar, sharing and Docs writes use the caller's current account permissions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Mail, items and chat                         | `orchestration.send`, `orchestration.workerStart`, `bots.items.owner.status` without a comment and `bots.items.owner.snooze` keep actual actor attribution. `bots.items.owner.comment`, `agentSession.send`, `agentSession.sendRecorded`, `bots.takeOver` and `bots.fork.handoffChat` cannot create owner evidence from a bot. A standalone local request after taint uses a clean provider context in the same visible chat. A verified comment delivers only its own text. `orchestration.approvalAnswer` and `orchestration.gateResolve` retain the existing decision identity. `bots.import.done` and `bots.connector.offer` post only status in the verified actor's chat.                                                                                                                                             |
| Delegation and renderer                      | Switch, revocation, proof creation, audit mutation, pairing and raw Orca input stay protected. `computer.orcaBots`, `computer.orcaBot` and `computer.openOrcaBotSettings` use the mediated selected-bot route. The `computer.bot` grant names a bot and action. [Business delivery tests](../src/main/fork-assistant/willy-owner-business-delivery.test.ts) revoke a grant while the renderer is selecting a target.                                                                                                                                                                                                                                                                                                                                                                                                        |
| Provider results                             | Use the [provider procedures](willy-owner-authority.md#provider-verification) for actual browser, host and CLI results. Starting a flow reports pending. The bot gets no raw return or credential. [Audit recovery](../src/main/runtime/rpc/methods/provider-reconciliation-notices.ts) retries missed status delivery at startup and when Justin reads the audit, using a durable outbox and deterministic notice ID. Unknown account evidence is recorded as an unverified return. Older audit rows without a route cannot be recovered this way.                                                                                                                                                                                                                                                                         |
| Files                                        | Current routes recheck the resolved path and local host, protect private files, bot homes and SOUL, and refuse directory/symlink transfers for verified mutations. `files.saveBegin`, `files.saveChunk`, `files.saveCommit`, `files.uploadBegin`, `files.uploadCommit` and mobile clipboard staging retain their caller and upload rules. Their security boundary is unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Other business routes                        | The same classifier covers `automation.runNow`, `bots.groups.stop`, `bots.groups.newThread`, `bots.groups.renameThread`, `bots.tidyUp.undo`, `folderWorkspace.create`, `folderWorkspace.update`, `worktree.archive` and `worktree.restore`. Existing free workspace, git, calendar, Gmail draft and chat operations outside the named list keep their established dispatch behavior.                                                                                                                                                                                                                                                                                                                                                                                                                                        |

| Operation                  | Effect and grant binding                                                                                                                                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `github.uploadAttachment`  | Bot- and provider-launch-bound staged bytes. The grant names the GitHub owner, repository, file name, media type and SHA-256 of the content. Staging IDs are assigned by Orca. Ordinary raw bot uploads and unfenced clipboard staging are refused.                |
| `bots.tidyUp.now`          | Exact bot ID. Rechecks the originating request before starting queued work and applying its result. Audit distinguishes accepted work from completion. A later input or revocation can prevent applying pending work.                                              |
| `bots.composio.add`        | Exact bot ID. Uses the host's existing key. If a key is needed, Orca shows the credential prompt and checks the original request again before adding the tool. A trusted operator can still save a key from a stale card without continuing the expired operation. |
| `bots.composio.declineKey` | Exact bot and credential prompt IDs for a grant. Replacing or dismissing a prompt invalidates its scope. Records the decline without handling a key.                                                                                                               |
| `bots.composio.removeKey`  | Exact connected project revision and explicit event removal choice for a grant. Serializes with event setup and checks the current project before mutation.                                                                                                        |
| `orcaAccount.signOut`      | Exact active profile ID for a grant. Audit completion uses the originating store, including after local sign-out. Remote revocation already submitted cannot be undone.                                                                                            |

`mcpServers.copy` and `mcpServers.move` can copy commands or hidden credentials and need a typed preview and revalidation. `bots.fork.setProjectComputer`, `bots.fork.setDefaultComputer` and `repo.addRemote` can route an effect to another execution host. Composio event setup and Slack application handoff include incoming event or account authority. `linear.connect`, `jira.connect` and `bitbucket.connect` take raw human credentials and retain their separate trusted enrollment UI. The alternate finish and redeem methods preserve the original provider return boundary. They cannot take provider proof from a bot. Standard Slack posts/replies/reactions are eligible. Staged uploads and opaque connector actions retain their existing checks.

## Account namespace

The baseline adds a reach hold to non-read account commands under [command classification](../src/main/fork-assistant/command-classification.ts). Existing caller permissions still apply.

### Legacy namespace hold and downstream checks

- `accounts.addClaudeFromConfigDir`, `accounts.addCodexFromHome`, `accounts.addDataFromHome`, `accounts.antigravityAddCurrent`, `accounts.antigravityChatApiKeyClear`
- `accounts.antigravityChatApiKeySave`, `accounts.antigravityChatApiKeyStatus`, `accounts.antigravityChatAuthApply`, `accounts.antigravityChatAuthDetect`, `accounts.antigravityChatAuthGet`
- `accounts.antigravityChatSignInCancel`, `accounts.antigravityChatSignInComplete`, `accounts.antigravityChatSignInStart`, `accounts.antigravityChatSignInSubscribe`, `accounts.antigravityList`
- `accounts.antigravityLoginSubscribe`, `accounts.antigravityLoginUnsubscribe`, `accounts.antigravityMoveUnheldTerminals`, `accounts.antigravityReadCurrent`, `accounts.antigravityRemove`
- `accounts.antigravitySelect`, `accounts.beginClaudeSignIn`, `accounts.cancelClaudeSignIn`, `accounts.consumeCodexResetCredit`, `accounts.finishClaudeSignIn`
- `accounts.hostSignInCancel`, `accounts.hostSignInStart`, `accounts.hostSignInSubmitCode`, `accounts.hostSignInWait`, `accounts.minimaxClearApiKey`
- `accounts.minimaxClearSessionCookie`, `accounts.minimaxCredentialsStatus`, `accounts.minimaxSaveApiKey`, `accounts.minimaxSaveSessionCookie`, `accounts.removeClaude`
- `accounts.removeCodex`, `accounts.removeData`, `accounts.selectClaude`, `accounts.selectCodex`, `accounts.selectCodexForTarget`
- `accounts.selectData`, `accounts.setHostLaunchEnv`, `accounts.zcodePlanClearApiKey`, `accounts.zcodePlanCredentialsStatus`, `accounts.zcodePlanSaveApiKey`

### Baseline free read or subscription

- `accounts.list`, `accounts.listData`, `accounts.subscribe`, `accounts.unsubscribe`

### Local provider enrollment and session-bound status

- `accounts.localEnroll`, `accounts.localEnrollStatus`

### Direct and exact scoped label changes

- `accounts.renameClaude`, `accounts.renameCodex`

## Exact local grant methods

The CLI guide specifies how to supply a canonical argument digest for these methods.

- `accounts.renameClaude`, `accounts.renameCodex`, `agentSession.delete`, `automation.delete`, `bots.groups.stop`
- `bots.memory.edit`, `bots.memory.forget`, `bots.memory.undo`, `files.createDir`, `files.createDirNoClobber`
- `files.createFile`, `files.delete`, `files.write`, `files.writeIfUnchanged`, `folderWorkspace.delete`
- `folderWorkspace.update`, `projectGroup.delete`, `projectHostSetup.delete`, `repo.setBaseRef`, `repo.update`
- `settings.update`
