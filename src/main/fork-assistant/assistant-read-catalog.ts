// Decision 35 catalog: every RPC command in READ_REVIEWED_NAMESPACES is classified here as reading
// bot data (with where its target is named) or reading none.
type BotDataReadKind =
  | 'bot'
  | 'chat'
  | 'session-address'
  | 'dispatch'
  | 'task'
  | 'workspace'
  | 'server-path'
  | 'terminal'

/** Where a read names whose data it reads: a bot, a chat, a worker's dispatch, or a workspace (a
 *  bot's home). `in-handler`: the handler checks it (its target is found later, or it is the app's
 *  only). `app-only`: it can't tell whose chat it reads, so only the owner makes it. */
export type BotDataRead =
  | {
      kind: BotDataReadKind
      field: readonly string[]
      pathFields?: readonly string[]
      terminalField?: string
    }
  | { kind: 'in-handler' | 'app-only' }

const bot = (...field: string[]): BotDataRead => ({ kind: 'bot', field })
const chat = (...field: string[]): BotDataRead => ({ kind: 'chat', field })
const dispatch: BotDataRead = { kind: 'dispatch', field: ['dispatch'] }
const workspace: BotDataRead = { kind: 'workspace', field: ['worktree'] }
const workspaceWithPaths = (
  pathFields: readonly string[],
  terminalField?: string
): BotDataRead => ({
  kind: 'workspace',
  field: ['worktree'],
  pathFields,
  ...(terminalField ? { terminalField } : {})
})
const serverPath: BotDataRead = { kind: 'server-path', field: ['path'] }
const terminal: BotDataRead = { kind: 'terminal', field: ['terminal'] }
const dockOf: BotDataRead = { kind: 'session-address', field: ['party'] }
const appOnly: BotDataRead = { kind: 'app-only' }

export const BOT_DATA_READS: Readonly<Record<string, BotDataRead>> = {
  'bots.memory.read': bot('botId'),
  'bots.memory.history': bot('botId'),
  'bots.tidyUp.get': bot('botId'),
  'bots.activity': bot('botId'),
  'bots.work.list': bot('botId'),
  'bots.items.list': bot('botId'),
  'bots.items.show': bot('botId'),
  'bots.chats': bot('botId'),
  'bots.chatTree': bot('botId'),
  'bots.chats.search': bot('botId'),
  'agent.read': chat('id'),
  'agent.show': chat('id'),
  'agentSession.item': chat('sessionId'),
  'agentSession.history': chat('sessionId'),
  'agentSession.conversationOutline': chat('sessionId'),
  'agentSession.subscribe': chat('sessionId'),
  'agentSession.readVisual': chat('sessionId'),
  'agentSession.continuationContext': chat('sessionId'),
  'bots.fork.readChatEarlier': chat('sessionId'),
  'agentSession.options': chat('sessionId'),
  'agentSession.handoffStatus': chat('sessionId'),
  'agentSession.create': chat('forkFrom', 'sessionId'),
  'aiVault.prepareSessionResume': chat('sourceChat', 'sessionId'),
  'orchestration.workerShow': dispatch,
  'orchestration.workerRead': dispatch,
  'orchestration.workerTranscript': dispatch,
  'orchestration.dispatchShow': { kind: 'task', field: ['task'] },
  'orchestration.workerDockRead': dockOf,
  'orchestration.workerDockResult': dockOf,
  'orchestration.workerDockSubscribe': dockOf,
  'files.read': workspace,
  'files.readChunk': workspace,
  'files.readPreview': workspace,
  'files.readDocPreview': workspace,
  'files.readDocPreviewChunk': workspace,
  'files.readDir': workspace,
  'files.list': workspace,
  'files.listAll': workspace,
  'files.listMarkdownDocuments': workspace,
  'files.search': workspace,
  'files.searchPaths': workspace,
  'files.stat': workspace,
  'files.pathsExist': workspace,
  'files.readChatImage': workspaceWithPaths(['path']),
  'files.readTerminalArtifact': workspaceWithPaths(['absolutePath']),
  'files.readTerminalArtifactChunk': workspaceWithPaths(['absolutePath']),
  'files.readTerminalArtifactPreview': workspaceWithPaths(['absolutePath']),
  'files.statTerminalArtifact': workspaceWithPaths(['absolutePath']),
  'files.resolveTerminalPath': workspaceWithPaths(['pathText', 'cwd'], 'terminal'),
  'files.browseServerDir': serverPath,
  'session.readTerminalScrollback': workspace,
  'terminal.read': terminal,
  'terminal.show': terminal,
  // Already the app's only (fork-bots-read-access.ts), or filtered per bot by the sharing rule.
  'nativeChat.readSession': { kind: 'in-handler' },
  'nativeChat.subscribe': { kind: 'in-handler' },
  'aiVault.searchSessions': { kind: 'in-handler' },
  'bots.roster': { kind: 'in-handler' },
  'bots.soul.status': { kind: 'in-handler' },
  'bots.desktopReview.pending': { kind: 'in-handler' },
  'bots.chats.own': { kind: 'in-handler' },
  'bots.fork.chatPanes': { kind: 'in-handler' },
  'bots.fork.searchMemory': { kind: 'in-handler' },
  'bots.fork.previewStatusSweep': { kind: 'in-handler' },
  'bots.fork.runStatusSweep': { kind: 'in-handler' },
  'bots.fork.startStatusSweep': { kind: 'in-handler' },
  'bots.fork.statusSweepStatus': { kind: 'in-handler' },
  // What its review learned and its provider's replies; the person's alone (assistant-own-settings-gate.ts).
  'bots.fork.reviewAssistantChatsNow': appOnly,
  'bots.fork.checkAssistantProvider': appOnly,
  // Named by a file, which says nothing of whose chat it is: the app's only. Agents don't use these;
  // they get attachments as paths in their prompt.
  'aiVault.prepareSessionHandoff': appOnly,
  'aiVault.prepareSessionHandoffPrompt': appOnly,
  'agentSessionAttachment.read': appOnly,
  'agentSessionAttachment.readTextChunk': appOnly
}

/** The namespaces whose commands can return a chat's or a memory's content; each of their commands is
 *  in BOT_DATA_READS or here. */
export const READ_REVIEWED_NAMESPACES = [
  'agent',
  'agentSession',
  'agentSessionAttachment',
  'aiVault',
  'nativeChat',
  'session',
  'terminal',
  'files',
  'orchestration',
  'bots'
] as const

/** Commands in those namespaces that read no bot's memory or chats: they change things, show
 *  status or titles, or read the caller's own. */
export const NO_BOT_DATA_READS: Readonly<Record<string, string>> = {
  agent: 'launch launchReplay list send wait',
  agentSession:
    'accountUsage acknowledgeAttention agents approveAutoReviewDenial backgroundCommand cancel cancelUsageLimitContinue close commands continueInterrupted conversationCommand createSupport currentRequests delete ensure hold liveTextShown mcp modelCatalog queuedMessageDelete queuedMessageEditHold queuedMessageMove queuedMessageSend queuedMessageUpdate queuedMessagesResume regenerateName release rename respondToApproval respondToQuestion restartContinue restartLaunchSettled restartResumable restartResumableDismiss restartResume reveal rewind send sendRecorded setOption skipAsyncQuestions sleepWorkspace subscribeAvailability subscribeStatus subscribeTurnCompletions threadGoal toolCaller unsubscribe',
  agentSessionAttachment: 'uploadAbort uploadAppend uploadCommit uploadStart',
  aiVault: 'deleteSession listSessions resolveSessionTitles searchStatus setSearchEnabled',
  nativeChat: 'unsubscribe',
  session:
    'tabs.activate tabs.close tabs.closeLifecycle tabs.createTerminal tabs.list tabs.listAll tabs.move tabs.movePaneToNewTab tabs.setTabProps tabs.subscribe tabs.subscribeAll tabs.terminalShellChoices tabs.unsubscribe tabs.unsubscribeAll tabs.updatePaneLayout',
  terminal:
    'ackOutput adoptOrphans agentId agentStatus clearBuffer close closeAll closeTab create createAgentSession ensureAgentSession focus getAutoRestoreFit getDisplayMode inferCodexQuestionSkip inspectProcess isRunningAgent list multiplex openInputSession readKittyFile recoverPane rename resetInputModes resizeForClient resolveActive resolveIdentity resolvePane restoreFit reveal send setAutoRestoreFit setDisplayMode setPaneTitle setViewerColors sleep split stop stopExact subscribe subscribeClaudeAgentViews unsubscribe updateViewport viewClaudeAgent wait',
  files:
    'commitUpload copy createDir createDirNoClobber createFile delete formatText open openDiff rename replaceWithUpload saveAbort saveBegin saveChunk saveCommit unwatch uploadBegin uploadCommit watch write writeBase64 writeBase64Chunk writeIfUnchanged writeTerminalArtifact',
  orchestration:
    'approvalAnswer ask callerShow check dispatch federationAck federationAttachStart federationFleetSnapshot federationImport federationPull federationRead federationReadOutput federationRelease federationRetain federationShow federationStop gateCreate gateList gateResolve inbox partyLocation partyOpen peerMailAck peerMailDeliver peerMailPull peerMailReturn peerRunCancel reply requestShow reset run runCreate runCurrent runList runShow runStop runUse sessionAddress sessionWorkers taskCreate taskList workerAbandon workerApprovalsSubscribe workerApprovalsUnsubscribe workerAutoClose workerChatTouch workerDockAcknowledge workerDockStop workerKeepOpen workerList workerRelease workerRetain workerStart workerStop workerTerminalUserInput send taskUpdate',
  bots: 'access.decide access.list access.redeem agentChoices avatar.read avatar.slackIcon.upload avatar.slackIcon.wanted avatar.upload chat.open chat.reset chats.seen chats.unseen composio.add composio.app composio.apps composio.cancelConnect composio.checkLimit composio.connect composio.connections composio.declineKey composio.disconnect composio.events composio.eventsByHand composio.eventsStatus composio.key composio.remove composio.removeKey composio.setKey composio.setUpEvents composio.setup composio.startSetup composio.status connect.cancel connect.redeem connect.start connect.wait connector.offer connectors create createOffer delete fork.approveProjectJoin fork.assistantSettings fork.claudePlugins fork.continueWithModel fork.continueWithModelLimit fork.fileChat fork.finishChat fork.handoffChat fork.proposeDelegationControl fork.proposeSkill fork.proposeSoul fork.rewindChat fork.setAssistantAlwaysAllow fork.setAssistantFollowUps fork.setAssistantLimits fork.setAssistantRoutines fork.setAssistantToolFreeAgent fork.setBotAgentRules fork.setBotClaudePlugin fork.setBotCodexPlugins fork.setBotMemoryAgents fork.setBotMemorySharing fork.setBotProject fork.setBotReportsTo fork.setBotSkill fork.setDefaultComputer fork.setProjectBots fork.setProjectComputer fork.setProjectInstructions fork.setProjectLeader fork.setProjectMemorySharing fork.setProjectReportsTo fork.settings fork.switchChatModel fork.unarchiveChat github.setDefaultBot github.state github.unlink github.users googleSetup.answer googleSetup.importHostKey googleSetup.read googleSetup.start googleSetup.write groups.create groups.delete groups.list groups.newThread groups.read groups.renameThread groups.reorder groups.send groups.stop groups.update import.done import.plan import.sources items.add items.cancel items.comment items.done items.link items.owner.comment items.owner.list items.owner.opened items.owner.show items.owner.snooze items.owner.status items.set kickoff.retry linear.members linear.setDefaultBot linear.state linear.unlink list lookAround.lookNow lookAround.set memory.edit memory.forget memory.undo offer.answer providerCheck.start providerCheck.wait request.outcome sendRunAgain session.start share.prepare share.publish share.review share.status share.stop share.view skillProjects.scan slack.adoptApp slack.forgetGrant slack.handOff slack.members slack.remove slack.saveGrant slack.setPostAs slack.setUpApp slack.state suggest suggestions.dismiss suggestions.start takeOver templates.suggest tidyUp.now tidyUp.undo tools.add tools.cancelProblems tools.connect tools.context tools.details tools.finishSignIn tools.list tools.problems tools.remove tools.setHostMcpServers tools.signIn.cancel tools.signIn.finish tools.signIn.start tools.signIn.wait tools.signInStatus tools.update upNext.seen upNext.unseen update work.forget'
}
