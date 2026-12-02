// Separate from the handlers so registering the lazy group does not load them at startup.
export const FORK_BOTS_IPC_CHANNELS = [
  'forkBots:listChatProjects',
  'forkBots:setChatProject',
  'forkBots:listProjectRooms',
  'forkBots:listAsks',
  'forkBots:declineAsk',
  'forkBots:approveAsk',
  'forkBots:listActivity',
  'forkBots:undoActivity',
  'forkBots:readAlwaysAllow',
  'forkBots:writeAlwaysAllow',
  'forkBots:lastProviderCheck',
  'forkBots:checkProvider',
  'forkBots:readToolFreeAgent',
  'forkBots:writeToolFreeAgent',
  'forkBots:readLimits',
  'forkBots:writeLimits',
  'forkBots:reviewNow',
  'forkBots:readRoutines',
  'forkBots:writeRoutines',
  'forkBots:followUpsOn',
  'forkBots:setFollowUps'
] as const
