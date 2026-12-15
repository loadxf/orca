import { isDeepStrictEqual } from 'node:util'
import type { WillyDelegationScope } from '../../shared/fork-assistant/willy-delegation-scope'
import { WILLY_BOT_ID } from './willy-owner-identity'

type Scope = WillyDelegationScope[number]

const methods = {
  'bot.launch': 'bots.update',
  'bot.soul': 'bots.fork.proposeSoul',
  'bot.pause': 'bots.update',
  'bot.writeSkill': 'bots.fork.proposeSkill',
  'bot.skill': 'bots.fork.setBotSkill',
  'project.assignBot': 'bots.fork.setBotProject',
  'project.approveJoin': 'bots.fork.approveProjectJoin',
  'item.status': 'bots.items.owner.status',
  'item.snooze': 'bots.items.owner.snooze',
  'schedule.enable': 'automation.update',
  'projectGroup.rename': 'projectGroup.update',
  'repo.visibility': 'repo.setHidden',
  'chat.finish': 'bots.fork.finishChat',
  'chat.unarchive': 'bots.fork.unarchiveChat',
  'chat.continue': 'bots.fork.continueWithModel',
  'chat.switchModel': 'bots.fork.switchChatModel',
  'room.newThread': 'bots.groups.newThread',
  'room.renameThread': 'bots.groups.renameThread',
  'computer.bot': 'computer.orcaBot'
} as const satisfies Record<Scope['action'], string>

const delegatedMethods = new Set<string>(Object.values(methods))

export function isWillyDelegatedMethod(method: string): boolean {
  return delegatedMethods.has(method)
}

function permits(scope: Scope, params: unknown): boolean {
  if (typeof params !== 'object' || params === null) {
    return false
  }
  switch (scope.action) {
    case 'bot.launch':
      return (
        'botId' in params &&
        params.botId === scope.botId &&
        'launchSelection' in params &&
        Boolean(params.launchSelection) &&
        'updates' in params &&
        isDeepStrictEqual(params.updates, {})
      )
    case 'bot.soul':
      return (
        scope.botId.toLowerCase() !== WILLY_BOT_ID &&
        'botId' in params &&
        params.botId === scope.botId
      )
    case 'bot.pause':
      return (
        'botId' in params &&
        params.botId === scope.botId &&
        !('launchSelection' in params && params.launchSelection !== undefined) &&
        'updates' in params &&
        isDeepStrictEqual(params.updates, { paused: scope.paused })
      )
    case 'bot.writeSkill':
      return (
        'botId' in params &&
        params.botId === scope.botId &&
        'skill' in params &&
        params.skill === scope.skill
      )
    case 'computer.bot':
      return (
        'botId' in params &&
        params.botId === scope.botId &&
        'action' in params &&
        params.action === scope.control
      )
    case 'item.status':
      return (
        'status' in params &&
        params.status === scope.status &&
        'items' in params &&
        isDeepStrictEqual(params.items, [scope.uid]) &&
        !('comment' in params && params.comment !== undefined)
      )
    case 'item.snooze':
      return (
        'until' in params &&
        params.until === scope.until &&
        'items' in params &&
        Array.isArray(params.items) &&
        params.items.length === 1 &&
        // Params were parsed by the owner-snooze schema.
        params.items[0]?.item === scope.uid
      )
    case 'schedule.enable':
      return isDeepStrictEqual(params, { id: scope.id, updates: { enabled: scope.enabled } })
    case 'projectGroup.rename':
      return isDeepStrictEqual(params, { groupId: scope.groupId, updates: { name: scope.name } })
    case 'bot.skill':
    case 'chat.continue':
    case 'chat.finish':
    case 'chat.switchModel':
    case 'chat.unarchive':
    case 'project.approveJoin':
    case 'project.assignBot':
    case 'repo.visibility':
    case 'room.newThread':
    case 'room.renameThread': {
      const { action: _action, ...allowed } = scope
      return isDeepStrictEqual(allowed, params)
    }
  }
}

export function willyDelegatedAction(
  scope: WillyDelegationScope,
  method: string,
  params: unknown
): string | undefined {
  const matched = scope.find((entry) => methods[entry.action] === method && permits(entry, params))
  if (!matched) {
    return undefined
  }
  // Duplicate or reordered input keys describe the same single-use action.
  return JSON.stringify(Object.entries(matched).sort(([a], [b]) => a.localeCompare(b)))
}
