import { isDeepStrictEqual } from 'node:util'
import type { WillyDelegationScope } from '../../shared/fork-assistant/willy-delegation-scope'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { willyGoogleActionArgs } from '../../shared/fork-assistant/willy-google-actions'
import { willyAccountSelection } from '../../shared/fork-assistant/willy-account-selection'
import { willyArtifactArgs } from './willy-artifact-action'
import { willySlackPostArgs } from '../../shared/fork-assistant/willy-slack-action'
import { WillyJiraComment } from '../../shared/fork-assistant/willy-jira-comment'
import { WillyWebhookCall } from '../../shared/fork-assistant/willy-webhook-call'
import { WillyLinearComment } from '../../shared/fork-assistant/willy-linear-comment'
import { willyEnrollmentArgs } from '../../shared/fork-assistant/willy-provider-enrollment'
import { willyHostedSetupArgs } from '../../shared/fork-assistant/willy-hosted-setup'
import { WILLY_EXACT_BUSINESS_METHODS } from '../../shared/fork-assistant/willy-exact-business-methods'
import { explicitBusinessTarget, permitsWillyOrdinaryOperation } from './willy-ordinary-operations'
import { willyEffectDigest } from './willy-effect-digest'

type Scope = WillyDelegationScope[number]

const methods = {
  'bots.connect.start': 'bots.connect.start',
  'bots.slack.setUpApp': 'bots.slack.setUpApp',
  'bots.composio.connect': 'bots.composio.connect',
  'bots.composio.setup': 'bots.composio.setup',
  'bots.composio.startSetup': 'bots.composio.startSetup',
  'accounts.localEnroll': 'accounts.localEnroll',
  'slack.post': 'connector.act',
  'jira.addIssueComment': 'jira.addIssueComment',
  'webhooks.call': 'webhooks.call',
  'linear.addIssueComment': 'linear.addIssueComment',
  'bots.tools.signIn.start': 'bots.tools.signIn.start',
  'mcpServers.signIn.start': 'mcpServers.signIn.start',
  'plugins.consent': 'plugins.consent',
  'google.signIn.start': 'google.signIn.start',
  'orcaAccount.signIn.start': 'orcaAccount.signIn.start',
  'bots.slack.adoptApp': 'bots.slack.adoptApp',
  'plugins.setEnabled': 'plugins.setEnabled',
  'google.calendar.create': 'google.calendar.create',
  'google.calendar.delete': 'google.calendar.delete',
  'google.drive.share': 'google.drive.share',
  'google.docs.comment': 'google.docs.comment',
  'linear.selectWorkspace': 'linear.selectWorkspace',
  'jira.selectSite': 'jira.selectSite',
  'artifacts.share': 'artifacts.share',
  'artifacts.publish': 'artifacts.publish',
  'artifacts.delete': 'artifacts.delete',
  'artifacts.unshare': 'artifacts.unshare',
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
} as const satisfies Record<Exclude<Scope['action'], 'business.effect'>, string>

const delegatedMethods = new Set<string>([
  ...Object.values(methods),
  ...WILLY_EXACT_BUSINESS_METHODS
])

export function isWillyDelegatedMethod(method: string): boolean {
  return delegatedMethods.has(method)
}

function permits(scope: Scope, params: unknown): boolean {
  if (typeof params !== 'object' || params === null) {
    return false
  }
  switch (scope.action) {
    case 'business.effect':
      return (
        permitsWillyOrdinaryOperation(scope.method, params) &&
        explicitBusinessTarget(scope.method, params) &&
        willyEffectDigest(scope.method, params) === scope.digest
      )
    case 'bots.connect.start':
    case 'bots.slack.setUpApp':
    case 'bots.composio.connect':
    case 'bots.composio.setup':
    case 'bots.composio.startSetup':
      return isDeepStrictEqual(scope.args, willyHostedSetupArgs(scope.action, params))
    case 'accounts.localEnroll':
    case 'bots.tools.signIn.start':
    case 'mcpServers.signIn.start':
    case 'plugins.consent':
    case 'google.signIn.start':
    case 'orcaAccount.signIn.start':
    case 'bots.slack.adoptApp':
    case 'plugins.setEnabled':
      return isDeepStrictEqual(scope.args, willyEnrollmentArgs(scope.action, params))
    case 'slack.post':
      return isDeepStrictEqual(scope.args, willySlackPostArgs('connector.act', params))
    case 'jira.addIssueComment':
      return isDeepStrictEqual(scope.args, WillyJiraComment.safeParse(params).data)
    case 'webhooks.call':
      return isDeepStrictEqual(scope.args, WillyWebhookCall.safeParse(params).data)
    case 'linear.addIssueComment':
      return isDeepStrictEqual(scope.args, WillyLinearComment.safeParse(params).data)
    case 'artifacts.share':
    case 'artifacts.publish':
    case 'artifacts.delete':
    case 'artifacts.unshare':
      return isDeepStrictEqual(scope.args, willyArtifactArgs(scope.action, params))
    case 'linear.selectWorkspace':
    case 'jira.selectSite':
      return isDeepStrictEqual(scope.args, willyAccountSelection(scope.action, params))
    case 'google.calendar.create':
    case 'google.calendar.delete':
    case 'google.drive.share':
    case 'google.docs.comment':
      return isDeepStrictEqual(scope.args, willyGoogleActionArgs(scope.action, params))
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
  const matched = scope.find(
    (entry) =>
      (entry.action === 'business.effect' ? entry.method : methods[entry.action]) === method &&
      permits(entry, params)
  )
  if (!matched) {
    return undefined
  }
  // Duplicate or reordered input keys describe the same single-use action.
  return JSON.stringify(Object.entries(matched).sort(([a], [b]) => a.localeCompare(b)))
}
