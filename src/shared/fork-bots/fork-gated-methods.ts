/** Where an older CLI put a bot chat's caller token: in the params of gated commands only. The CLI
 *  now sends it on every call in the request envelope (`forkCallerToken`). */
export const FORK_CALLER_TOKEN_PARAM = 'forkCallerToken'

/**
 * Commands that read or change bots' memory or chats, or change the owner-only bots settings. An
 * agent calling one must prove its bot and chat with a caller token; the person, in the app or on a
 * phone, needs none.
 */
export const FORK_GATED_RPC_METHODS: ReadonlySet<string> = new Set([
  'bots.memory.forget',
  'bots.memory.edit',
  'bots.memory.history',
  'bots.memory.undo',
  'bots.memory.read',
  'bots.fork.searchMemory',
  'bots.tidyUp.now',
  'bots.tidyUp.undo',
  'bots.chats',
  'bots.chats.search',
  'bots.chatTree',
  'bots.chats.own',
  'bots.fork.chatPanes',
  'bots.fork.setDefaultComputer',
  'bots.fork.setProjectComputer',
  'bots.fork.setProjectBots',
  'bots.fork.setProjectInstructions',
  'bots.fork.setBotProject',
  'bots.fork.setProjectLeader',
  'bots.fork.setProjectReportsTo',
  'bots.fork.setBotReportsTo',
  'bots.fork.setBotAgentRules',
  'bots.fork.setBotSkill',
  'bots.fork.setBotClaudePlugin',
  'bots.fork.setBotCodexPlugins',
  'bots.fork.setBotMemorySharing',
  'bots.fork.setBotMemoryAgents',
  'bots.fork.setProjectMemorySharing',
  'bots.fork.fileChat',
  'bots.fork.approveProjectJoin',
  'bots.fork.continueWithModel',
  'bots.fork.switchChatModel',
  'bots.fork.readChatEarlier',
  'bots.fork.rewindChat',
  'bots.fork.handoffChat',
  'bots.fork.finishChat',
  'bots.fork.unarchiveChat',
  'bots.fork.previewStatusSweep',
  'bots.fork.runStatusSweep',
  'bots.fork.startStatusSweep',
  'bots.fork.statusSweepStatus',
  // The assistant's own settings: refused to any agent outright (assistant-own-settings-gate.ts).
  'bots.fork.assistantSettings',
  'bots.fork.setAssistantAlwaysAllow',
  'bots.fork.setAssistantToolFreeAgent',
  'bots.fork.setAssistantLimits',
  'bots.fork.setAssistantRoutines',
  'bots.fork.setAssistantFollowUps',
  'bots.fork.checkAssistantProvider',
  'bots.fork.reviewAssistantChatsNow'
])
