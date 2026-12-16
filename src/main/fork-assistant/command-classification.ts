// Plan 5.4: every Orca command is either on the ask-first list or free. The test beside this file fails
// when upstream adds a command that is neither, so each new one is looked at once.
import {
  ASK_FIRST_COMMANDS,
  ASK_FIRST_NAMESPACES,
  type AskFirstCommand
} from './ask-first-commands'

/** Namespaces that only read, or act on this computer and Orca itself: terminals, the browser,
 *  layout, servers, pairing (owner-gated on its own). Spending in the browser is judged by page. */
export const FREE_NAMESPACES: ReadonlySet<string> = new Set([
  'agentActivity',
  'agentCliUpdate',
  'agentHooks',
  'agentSessionAttachment',
  'agentTeams',
  'clipboard',
  'computer',
  'desktop',
  'desktopBrowserBridge',
  'diagnostics',
  'emulator',
  'environment',
  'layout',
  'linkPreview',
  'managedRuntime',
  'markdown',
  'mobileWeb',
  'nativeChat',
  'network',
  'notifications',
  'preflight',
  'reference',
  'runtime',
  'runtimeEnvironment',
  'session',
  'sidebarInputs',
  'sidebarSession',
  'speech',
  'stats',
  'status',
  'terminal',
  'terminalDaemon',
  'ui',
  'updater',
  'usage',
  'workspacePorts',
  'workspaceCleanup',
  'browser',
  'orcad',
  'managedServer',
  'ssh',
  'host',
  'mobileRelay',
  'pairing',
  'hostedReview'
])

/** A command named for reading is free wherever it is. */
export const READ_COMMAND_NAME =
  /^(get|list|read|show|search|status|check|find|preview|query|describe|watch|subscribe|inspect|count|diff|log|fetch|peek|probe|lookup|stat|has|is|can|which|whoami|capabilities|catalog|detect|wait|outline|history|tree|roster|recent|summary|info|view|stream|tail|poll|unsubscribe|health|ping|current)(?=[A-Z]|$)/

/** The rest of the free commands, by namespace: work inside Orca and its workspaces, handing work to
 *  other bots and agents, drafts, archiving mail, and the caller's own things. */
export const FREE_COMMANDS: Readonly<Record<string, string>> = {
  agent: 'launch launchReplay send',
  agentSession:
    'accountUsage acknowledgeAttention agents approveAutoReviewDenial backgroundCommand cancel cancelUsageLimitContinue close commands continuationContext continueInterrupted conversationCommand conversationOutline create createSupport ensure handoffStatus hold item liveTextShown mcp modelCatalog options queuedMessageDelete queuedMessageEditHold queuedMessageMove queuedMessageSend queuedMessageUpdate queuedMessagesResume regenerateName release rename restartContinue restartLaunchSettled restartResumable restartResumableDismiss restartResume reveal rewind send sendRecorded setOption skipAsyncQuestions sleepWorkspace threadGoal toolCaller',
  aiVault:
    'prepareSessionHandoff prepareSessionHandoffPrompt prepareSessionResume resolveSessionTitles setSearchEnabled',
  artifacts: 'mobileList update',
  automation: 'runNow runs',
  bots: 'activity agentChoices avatar.slackIcon.wanted chat.open chatTree chats chats.own chats.seen chats.unseen composio.app composio.apps composio.cancelConnect composio.connections composio.events composio.eventsStatus composio.key connect.cancel connectors createOffer desktopReview.pending fork.chatPanes fork.claudePlugins fork.continueWithModelLimit fork.fileChat fork.proposeDelegationControl fork.runStatusSweep fork.settings fork.startStatusSweep github.state github.users groups.newThread groups.renameThread groups.send groups.stop import.plan import.sources items.add items.cancel items.comment items.done items.link items.owner.comment items.owner.opened items.owner.snooze items.set kickoff.retry linear.members linear.state lookAround.lookNow offer.answer providerCheck.start request.outcome sendRunAgain session.start share.review skillProjects.scan slack.members slack.state suggest suggestions.dismiss suggestions.start templates.suggest tools.cancelProblems tools.context tools.details tools.problems tools.signIn.cancel tools.signInStatus upNext.seen upNext.unseen',
  connector: 'leaveThread slackMirror.set wakeReplyPlace',
  files:
    'browseServerDir formatText open openDiff pathsExist resolveTerminalPath saveAbort saveBegin saveChunk saveCommit unwatch uploadBegin uploadCommit writeTerminalArtifact',
  folderWorkspace: 'create update',
  git: 'abortMerge abortRebase atRiskLocalFiles blame branchCompare branchDiff bulkDiscard bulkStage bulkUnstage cancelGenerateCommitMessage cancelGeneratePullRequestFields checkout cherryPick commit commitCompare commitDiff completeMerge conflictOperation continueRebase createBranch discard discoverCommitMessageModels fastForward forkSync generateCommitMessage generatePullRequestFields localBranches mutationInFlight pull rebaseAutoStash rebaseFromBase refs remoteCommitUrl remoteFileUrl resolveConflict revert sequencerAbort sequencerContinue stage submoduleStatus switchBranch unstage upstreamStatus',
  github:
    'issue prCheckDetails prChecks prComments prFileContents prForBranch project.resolveRef project.workItemDetailsBySlug rateLimit repoSlug repoUpstream rerunPRChecks setPRFileViewed validateAccountBinding workItem workItemByOwnerRepo workItemDetails',
  gitlab: 'diagnoseAuth jobTrace rateLimit retryJob todos workItemByPath workItemDetails',
  google:
    'calendar.calendars calendar.suggestTime client.export docs.append docs.create docs.replace drive.download drive.mkdir drive.move drive.upload gmail.attachment gmail.draft gmail.modify sheets.append sheets.create sheets.upsert sheets.write signIn.cancel',
  jira: 'attachmentImage cancelGenerateIssueSummary generateIssueSummary issueComments issueCommentsStream testConnection',
  linear:
    'agentIssueList agentProjectList agentSearchIssues agentTeamLabels agentTeamList agentTeamMembers agentTeamStates issueComments issueContext mcpListIssues resolveCurrentIssue teamLabels teamMembers teamStates testConnection',
  mcpServers:
    'cancelProblems details discover problems sessions.restart sessions.stale signIn.cancel',
  orcaAccount: 'signIn.cancel',
  orchestration:
    'approvalAnswer ask callerShow dispatch dispatchShow federationAck federationAttachStart federationFleetSnapshot federationImport federationPull federationRead federationReadOutput federationRelease federationRetain federationShow federationStop gateCreate gateList gateResolve inbox partyLocation partyOpen peerMailAck peerMailDeliver peerMailPull peerMailReturn peerRunCancel reply requestShow reset run runCreate runCurrent runList runShow runStop runUse send sessionAddress sessionWorkers taskCreate taskList taskUpdate workerAbandon workerApprovalsSubscribe workerApprovalsUnsubscribe workerAutoClose workerChatTouch workerDockAcknowledge workerDockRead workerDockResult workerDockStop workerDockSubscribe workerKeepOpen workerList workerRead workerRelease workerRetain workerShow workerStart workerStop workerTerminalUserInput workerTranscript',
  pairedServerAsks: 'allowances introduce',
  plugins:
    'devEmit devHook devInspect devLoad devRequest devUnload invokeCommand open panelAction refresh restart shot shotChrome shotEditor shotReplay',
  projectGroup: 'scanNested',
  repo: 'baseRefDefault defaultCreateParent gitAvailable hooks hooksCheck issueCommandRead issueCommandWrite removeSparsePreset reorder saveSparsePreset setupScriptImports sparsePresets',
  settings: 'mutateNativeChatSessionOptions updatePRBotAuthorOverride updateTerminalQuickCommands',
  skills:
    'beginUpload cancelInstall cancelUpload discover executeBundledOrca planBundledOrca uploadChunk',
  webhooks: 'calls card reveal sample secret',
  worktree:
    'activate adoptProvisionedRoot archive autoName.availability autoName.dismiss autoName.retry create detectedList lineageList persistSortOrder prefetchCreateBase ps releaseBotHome resolveCallerParent resolveMrBase resolvePrBase restore runApprovedSetup set sleep teardownMissingTerminals'
}

const freeByNamespace = new Map(
  Object.entries(FREE_COMMANDS).map(([namespace, names]) => [namespace, new Set(names.split(' '))])
)

export type CommandClass = AskFirstCommand | { kind: 'free' } | { kind: 'unclassified' }

export function classifyCommand(method: string): CommandClass {
  const listed = ASK_FIRST_COMMANDS[method]
  if (listed) {
    return listed
  }
  const dot = method.indexOf('.')
  const namespace = dot === -1 ? method : method.slice(0, dot)
  if (FREE_NAMESPACES.has(namespace)) {
    return { kind: 'free' }
  }
  const rest = method.slice(dot + 1)
  if (
    READ_COMMAND_NAME.test(rest.split('.').pop() ?? '') ||
    freeByNamespace.get(namespace)?.has(rest)
  ) {
    return { kind: 'free' }
  }
  return ASK_FIRST_NAMESPACES[namespace] ?? { kind: 'unclassified' }
}
