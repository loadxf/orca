export const WILLY_EXACT_BUSINESS_METHODS = [
  'accounts.renameClaude',
  'accounts.renameCodex',
  'agentSession.delete',
  'automation.delete',
  'bots.groups.stop',
  'bots.memory.edit',
  'bots.memory.forget',
  'bots.memory.undo',
  'folderWorkspace.delete',
  'folderWorkspace.update',
  'files.createDir',
  'files.createDirNoClobber',
  'files.createFile',
  'files.delete',
  'files.write',
  'files.writeIfUnchanged',
  'projectGroup.delete',
  'projectHostSetup.delete',
  'repo.setBaseRef',
  'repo.update',
  'settings.update'
] as const

export type WillyExactBusinessMethod = (typeof WILLY_EXACT_BUSINESS_METHODS)[number]

export function isWillyExactBusinessMethod(method: string): method is WillyExactBusinessMethod {
  return WILLY_EXACT_BUSINESS_METHODS.some((entry) => entry === method)
}
