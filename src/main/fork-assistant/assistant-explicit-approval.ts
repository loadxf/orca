const HUMAN_BOT_ACTIONS: ReadonlySet<string> = new Set([
  'bots.create',
  'bots.takeOver',
  'bots.fork.setBotAgentRules',
  'bots.fork.setBotSkill',
  'bots.fork.setBotMemorySharing',
  'bots.fork.setBotMemoryAgents',
  'bots.fork.setBotProject',
  'bots.fork.setProjectBots',
  'bots.fork.approveProjectJoin'
])

export function humanBotUpdate(updates: unknown): string | undefined {
  if (updates === null || typeof updates !== 'object') {
    return undefined
  }
  const hasValue = (key: string) =>
    Object.getOwnPropertyDescriptor(updates, key)?.value !== undefined
  if (hasValue('slackMirror')) {
    return 'Only the owner can change what posts to Slack'
  }
  return ['members', 'addMembers', 'permissionMode'].some(hasValue)
    ? 'Only your owner changes your Who can ask or permissions, in Orca.'
    : undefined
}

export function requiresExplicitBotApproval(method: string, params: unknown): boolean {
  return (
    HUMAN_BOT_ACTIONS.has(method) ||
    (method === 'bots.update' &&
      typeof params === 'object' &&
      params !== null &&
      humanBotUpdate(Object.getOwnPropertyDescriptor(params, 'updates')?.value) !== undefined)
  )
}
