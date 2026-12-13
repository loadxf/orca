// Decision 35: no bot reads the assistant's memory or chats. Every Orca command that reads a bot's
// memory or chats is listed here with where its target is named, and refused at the one point every
// call passes when that target is the assistant and the caller is neither the owner nor the
// assistant. The test beside this file fails when a command in these namespaces is neither listed
// nor named as reading no bot's data.
import { botHomeFolder } from '../bots/bot-home'
import { browseTargetInsideHome } from '../fork-bots/fork-bot-home-files'
import { forkCallerOf } from '../fork-bots/fork-caller'
import { FORK_MEMORY_NOT_SHARED } from '../fork-bots/fork-memory-sharing'
import { forkBotOfSession, forkSessionBotsInstalled } from '../fork-bots/fork-session-bot'
import { isOwnerRpcCaller } from '../fork-pairing/owner-caller'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { RpcContext } from '../runtime/rpc/core'
import {
  isPathInsideOrEqual,
  isWindowsAbsolutePathLike
} from '../../shared/file-access/cross-platform-path'
import { assistantBotId } from './assistant-mark'
import { parseOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'

/** Where a read names whose data it reads: a bot, a chat, a worker's dispatch, or a workspace (a
 *  bot's home). `in-handler`: the handler checks it (its target is found later, or it is the app's
 *  only). `app-only`: it can't tell whose chat it reads, so only the owner makes it. */
export type BotDataRead =
  | {
      kind:
        | 'bot'
        | 'chat'
        | 'session-address'
        | 'dispatch'
        | 'task'
        | 'workspace'
        | 'server-path'
        | 'terminal'
      field: readonly string[]
    }
  | { kind: 'in-handler' | 'app-only' }

const bot = (...field: string[]): BotDataRead => ({ kind: 'bot', field })
const chat = (...field: string[]): BotDataRead => ({ kind: 'chat', field })
const dispatch: BotDataRead = { kind: 'dispatch', field: ['dispatch'] }
const workspace: BotDataRead = { kind: 'workspace', field: ['worktree'] }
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
  'files.browseServerDir': serverPath,
  'session.readTerminalScrollback': workspace,
  'terminal.read': terminal,
  'terminal.show': terminal,
  // Already the app's only (fork-bots-read-access.ts), or filtered per bot by the sharing rule.
  'nativeChat.readSession': { kind: 'in-handler' },
  'nativeChat.subscribe': { kind: 'in-handler' },
  'aiVault.searchSessions': { kind: 'in-handler' },
  'bots.roster': { kind: 'in-handler' },
  'bots.chats.own': { kind: 'in-handler' },
  'bots.fork.chatPanes': { kind: 'in-handler' },
  'bots.fork.searchMemory': { kind: 'in-handler' },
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
    'commitUpload copy createDir createDirNoClobber createFile delete formatText open openDiff pathsExist readChatImage readTerminalArtifact readTerminalArtifactChunk readTerminalArtifactPreview rename replaceWithUpload resolveTerminalPath saveAbort saveBegin saveChunk saveCommit stat statTerminalArtifact unwatch uploadBegin uploadCommit watch write writeBase64 writeBase64Chunk writeIfUnchanged writeTerminalArtifact',
  orchestration:
    'approvalAnswer ask callerShow check dispatch federationAck federationAttachStart federationFleetSnapshot federationImport federationPull federationRead federationReadOutput federationRelease federationRetain federationShow federationStop gateCreate gateList gateResolve inbox partyLocation partyOpen peerMailAck peerMailDeliver peerMailPull peerMailReturn peerRunCancel reply requestShow reset run runCreate runCurrent runList runShow runStop runUse sessionAddress sessionWorkers taskCreate taskList workerAbandon workerApprovalsSubscribe workerApprovalsUnsubscribe workerAutoClose workerChatTouch workerDockAcknowledge workerDockStop workerKeepOpen workerList workerRelease workerRetain workerStart workerStop workerTerminalUserInput send taskUpdate',
  bots: 'access.decide access.list access.redeem agentChoices avatar.read avatar.slackIcon.upload avatar.slackIcon.wanted avatar.upload chat.open chat.reset chats.seen chats.unseen composio.add composio.app composio.apps composio.cancelConnect composio.checkLimit composio.connect composio.connections composio.declineKey composio.disconnect composio.events composio.eventsByHand composio.eventsStatus composio.key composio.remove composio.removeKey composio.setKey composio.setUpEvents composio.setup composio.startSetup composio.status connect.cancel connect.redeem connect.start connect.wait connector.offer connectors create createOffer delete fork.approveProjectJoin fork.assistantSettings fork.claudePlugins fork.continueWithModel fork.continueWithModelLimit fork.fileChat fork.finishChat fork.handoffChat fork.proposeSkill fork.proposeSoul fork.rewindChat fork.setAssistantAlwaysAllow fork.setAssistantFollowUps fork.setAssistantLimits fork.setAssistantRoutines fork.setAssistantToolFreeAgent fork.setBotAgentRules fork.setBotClaudePlugin fork.setBotCodexPlugins fork.setBotMemoryAgents fork.setBotMemorySharing fork.setBotProject fork.setBotReportsTo fork.setBotSkill fork.setDefaultComputer fork.setProjectBots fork.setProjectComputer fork.setProjectInstructions fork.setProjectLeader fork.setProjectMemorySharing fork.setProjectReportsTo fork.settings fork.switchChatModel fork.unarchiveChat github.setDefaultBot github.state github.unlink github.users googleSetup.answer googleSetup.importHostKey googleSetup.read googleSetup.start googleSetup.write groups.create groups.delete groups.list groups.newThread groups.read groups.renameThread groups.reorder groups.send groups.stop groups.update import.done import.plan import.sources items.add items.cancel items.comment items.done items.link items.owner.comment items.owner.list items.owner.opened items.owner.show items.owner.snooze items.owner.status items.set kickoff.retry linear.members linear.setDefaultBot linear.state linear.unlink list lookAround.lookNow lookAround.set memory.edit memory.forget memory.undo offer.answer request.outcome sendRunAgain session.start share.prepare share.publish share.review share.status share.stop share.view skillProjects.scan slack.adoptApp slack.forgetGrant slack.handOff slack.members slack.remove slack.saveGrant slack.setPostAs slack.setUpApp slack.state suggest suggestions.dismiss suggestions.start takeOver templates.suggest tidyUp.now tidyUp.undo tools.add tools.cancelProblems tools.connect tools.context tools.details tools.finishSignIn tools.list tools.problems tools.remove tools.setHostMcpServers tools.signIn.cancel tools.signIn.finish tools.signIn.start tools.signIn.wait tools.signInStatus tools.update upNext.seen upNext.unseen update work.forget'
}

const CHAT_PLACED_KINDS: ReadonlySet<string> = new Set([
  'chat',
  'session-address',
  'dispatch',
  'task'
])

function at(value: unknown, path: readonly string[]): unknown {
  let current = value
  for (const key of path) {
    current =
      typeof current === 'object' && current !== null
        ? Object.getOwnPropertyDescriptor(current, key)?.value
        : undefined
  }
  return current
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** The path or id a workspace selector names: past its `id:` or `path:` prefix, and whole when it
 *  is a raw Windows path, whose drive letter is not a prefix. */
export function selectorValue(selector: string): string {
  return isWindowsAbsolutePathLike(selector) ? selector : selector.slice(selector.indexOf(':') + 1)
}

/** A workspace selector names the bot's home by its folder workspace id or by a path inside it. */
export function namesHome(
  selector: string,
  home: { folderWorkspaceId: string; folder: string }
): boolean {
  const value = selectorValue(selector)
  return value.includes(home.folderWorkspaceId) || isPathInsideOrEqual(home.folder, value)
}

function readsAssistant(
  read: Extract<BotDataRead, { field: readonly string[] }>,
  params: unknown,
  runtime: Pick<OrcaRuntimeService, 'bots' | 'getOrchestrationDb' | 'terminalWorktreeId'>,
  assistantId: string
): boolean {
  const target = text(at(params, read.field))
  if (!target) {
    return false
  }
  switch (read.kind) {
    case 'bot':
      return target === assistantId
    case 'chat':
      return forkBotOfSession(target)?.botId === assistantId
    case 'session-address': {
      const session = parseOrcaSessionAddress(target)
      return session !== null && forkBotOfSession(session)?.botId === assistantId
    }
    case 'task': {
      const creator = text(
        at(runtime.getOrchestrationDb().getDispatchContext(target), ['creator_orca_session_id'])
      )
      return creator !== undefined && forkBotOfSession(creator)?.botId === assistantId
    }
    case 'dispatch': {
      const creator = text(
        at(runtime.getOrchestrationDb().getDispatchContextById(target), ['creator_orca_session_id'])
      )
      return creator !== undefined && forkBotOfSession(creator)?.botId === assistantId
    }
    case 'server-path': {
      const assistant = runtime.bots.list().find((entry) => entry.id === assistantId)
      return assistant !== undefined && browseTargetInsideHome(target, botHomeFolder(assistant))
    }
    case 'workspace':
    case 'terminal': {
      const assistant = runtime.bots.list().find((entry) => entry.id === assistantId)
      const selector = read.kind === 'terminal' ? runtime.terminalWorktreeId(target) : target
      return (
        assistant !== undefined &&
        selector !== null &&
        namesHome(selector, {
          folderWorkspaceId: assistant.folderWorkspaceId,
          folder: botHomeFolder(assistant)
        })
      )
    }
  }
}

export function assertMayReadAssistant(
  request: { method: string; params?: unknown },
  context: Pick<RpcContext, 'caller'> & {
    runtime: Pick<
      OrcaRuntimeService,
      'bots' | 'getOrchestrationDb' | 'terminalWorktreeId' | 'ensureStructuredAgentSessionHost'
    >
  },
  assistant: () => string | null = assistantBotId,
  chatsPlaced: () => boolean = forkSessionBotsInstalled
): void {
  const read = BOT_DATA_READS[request.method]
  const assistantId = read && read.kind !== 'in-handler' ? assistant() : null
  if (!read || read.kind === 'in-handler' || !assistantId || isOwnerRpcCaller(context.caller)) {
    return
  }
  if (read.kind === 'app-only') {
    throw new Error(`${FORK_MEMORY_NOT_SHARED}: ${request.method} is read only in the Orca app.`)
  }
  const caller = forkCallerOf(context)
  if (caller.kind === 'bot' && caller.botId === assistantId) {
    return
  }
  if (!('field' in read)) {
    return
  }
  // Before the chat host is up a chat's bot can't be told: start it, and have the caller ask again.
  if (CHAT_PLACED_KINDS.has(read.kind) && !chatsPlaced()) {
    void context.runtime.ensureStructuredAgentSessionHost().catch(() => undefined)
    throw new Error(`${FORK_MEMORY_NOT_SHARED}: chats are still loading; try again in a moment.`)
  }
  if (readsAssistant(read, request.params, context.runtime, assistantId)) {
    throw new Error(`${FORK_MEMORY_NOT_SHARED}: no bot reads the assistant's memory or chats.`)
  }
}
