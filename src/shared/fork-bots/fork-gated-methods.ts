/** The param a bot chat's `orca` call carries its caller token in, for the gated methods only. */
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
  'bots.fork.continueWithModel'
])

/**
 * Commands any agent may run that answer a bot's chat differently by who asks (the memory sharing
 * rules), that start agents a restricted bot may not (fork-fenceable-agents.ts), that post into a
 * bot's chat (fork-agent-send.ts), or that hand the caller's bot to the worker it starts: a bot
 * chat's `orca` call carries its token on these too, but none is required.
 */
export const FORK_CALLER_AWARE_RPC_METHODS: ReadonlySet<string> = new Set([
  // The assistant's own schedules are its own; another caller's that run it are the owner's (A07).
  'automation.create',
  'automation.update',
  'automation.delete',
  // What Orca refuses the assistant, which needs to know the call is its (A12).
  'worktree.create',
  'folderWorkspace.create',
  'repo.add',
  'repo.clone',
  'repo.create',
  'projectHostSetup.create',
  'projectHostSetup.clone',
  'projectHostSetup.setupExistingFolder',
  'agentSession.create',
  'orchestration.dispatch',
  'orchestration.run',
  'terminal.create',
  'terminal.send',
  'orchestration.workerTerminalUserInput',
  'agent.launch',
  'agent.launchReplay',
  'agent.read',
  'agent.send',
  'bots.roster',
  'orchestration.workerStart'
])
