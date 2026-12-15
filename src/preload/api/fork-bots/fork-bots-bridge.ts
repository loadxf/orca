import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'

export const forkBotsApi = {
  listChatProjects: () => ipcRenderer.invoke('forkBots:listChatProjects'),
  setChatProject: (args) => ipcRenderer.invoke('forkBots:setChatProject', args),
  listProjectRooms: () => ipcRenderer.invoke('forkBots:listProjectRooms'),
  listAsks: (scope) => ipcRenderer.invoke('forkBots:listAsks', scope),
  declineAsk: (args) => ipcRenderer.invoke('forkBots:declineAsk', args),
  approveAsk: (args) => ipcRenderer.invoke('forkBots:approveAsk', args),
  saveSoul: (args) => ipcRenderer.invoke('forkBots:saveSoul', args),
  readSoul: (botId, retry) => ipcRenderer.invoke('forkBots:readSoul', botId, retry),
  markAskChecked: (args) => ipcRenderer.invoke('forkBots:markAskChecked', args),
  listActivity: () => ipcRenderer.invoke('forkBots:listActivity'),
  willyDelegation: (update) => ipcRenderer.invoke('forkBots:willyDelegation', update),
  undoActivity: (args) => ipcRenderer.invoke('forkBots:undoActivity', args),
  readAlwaysAllow: () => ipcRenderer.invoke('forkBots:readAlwaysAllow'),
  writeAlwaysAllow: (settings) => ipcRenderer.invoke('forkBots:writeAlwaysAllow', settings),
  lastProviderCheck: () => ipcRenderer.invoke('forkBots:lastProviderCheck'),
  checkProvider: () => ipcRenderer.invoke('forkBots:checkProvider'),
  readToolFreeAgent: () => ipcRenderer.invoke('forkBots:readToolFreeAgent'),
  writeToolFreeAgent: (agent) => ipcRenderer.invoke('forkBots:writeToolFreeAgent', agent),
  readLimits: () => ipcRenderer.invoke('forkBots:readLimits'),
  writeLimits: (limits) => ipcRenderer.invoke('forkBots:writeLimits', limits),
  reviewNow: () => ipcRenderer.invoke('forkBots:reviewNow'),
  readRoutines: () => ipcRenderer.invoke('forkBots:readRoutines'),
  writeRoutines: (value) => ipcRenderer.invoke('forkBots:writeRoutines', value),
  followUpsOn: () => ipcRenderer.invoke('forkBots:followUpsOn'),
  learnThis: () => ipcRenderer.invoke('forkBots:learnThis'),
  setFollowUps: (on) => ipcRenderer.invoke('forkBots:setFollowUps', on),
  onChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('forkBots:changed', listener)
    return () => ipcRenderer.removeListener('forkBots:changed', listener)
  }
} satisfies PreloadApi['forkBots']
