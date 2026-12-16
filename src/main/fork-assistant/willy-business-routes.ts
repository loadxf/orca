import { DELEGATION_CONTROL_PROPOSAL } from '../../shared/fork-assistant/delegation-control-approval'
import {
  isWillyGoogleAction,
  willyGoogleActionArgs
} from '../../shared/fork-assistant/willy-google-actions'
import {
  isWillyAccountSelection,
  willyAccountSelection
} from '../../shared/fork-assistant/willy-account-selection'
import { isWillyArtifactAction, willyArtifactArgs } from './willy-artifact-action'
import {
  GOOGLE_PROVIDER_CHECK,
  isWillyProviderCheck,
  willyProviderCheckArgs
} from './willy-provider-check'
import { willySlackPostArgs } from '../../shared/fork-assistant/willy-slack-action'
import { WillyJiraComment } from '../../shared/fork-assistant/willy-jira-comment'
import { WillyWebhookCall } from '../../shared/fork-assistant/willy-webhook-call'
import { WillyLinearComment } from '../../shared/fork-assistant/willy-linear-comment'
import { permitsWillyOrdinaryOperation } from './willy-ordinary-operations'
import { willyOrdinaryOperation } from './willy-ordinary-catalog'
import {
  isWillyEnrollmentMethod,
  willyEnrollmentArgs
} from '../../shared/fork-assistant/willy-provider-enrollment'
import {
  isWillyHostedSetupMethod,
  willyHostedSetupArgs
} from '../../shared/fork-assistant/willy-hosted-setup'
import { STATUS_SWEEP_RPC_METHODS } from '../../shared/fork-bots/fork-status-sweep'

export const WILLY_ASSISTANT_BUSINESS_SETTINGS: ReadonlySet<string> = new Set([
  'bots.fork.assistantSettings',
  'bots.fork.setAssistantLimits',
  'bots.fork.setAssistantRoutines',
  'bots.fork.setAssistantFollowUps',
  'bots.fork.checkAssistantProvider',
  'bots.fork.reviewAssistantChatsNow'
])

// These handlers already resolve their targets on this host. Settings that control trust or
// extend tool access, and methods that can route effects elsewhere, need their own boundary.
const LOCAL_BUSINESS_METHODS = new Set([
  ...WILLY_ASSISTANT_BUSINESS_SETTINGS,
  DELEGATION_CONTROL_PROPOSAL,
  'bots.create',
  'bots.update',
  'bots.avatar.upload',
  'bots.fork.proposeSoul',
  'bots.fork.proposeSkill',
  'bots.fork.setBotProject',
  'bots.fork.setProjectBots',
  'bots.fork.setProjectInstructions',
  'bots.fork.setProjectLeader',
  'bots.fork.setProjectReportsTo',
  'bots.fork.setBotReportsTo',
  'bots.fork.setBotAgentRules',
  'bots.fork.setBotSkill',
  'bots.fork.rewindChat',
  'bots.fork.continueWithModel',
  'bots.fork.switchChatModel',
  'bots.fork.finishChat',
  'bots.fork.unarchiveChat',
  ...STATUS_SWEEP_RPC_METHODS,
  'bots.fork.approveProjectJoin',
  'bots.groups.create',
  'bots.groups.update',
  'bots.groups.reorder',
  'bots.groups.newThread',
  'bots.groups.renameThread',
  'bots.groups.delete',
  'bots.items.owner.status',
  'bots.items.owner.snooze',
  'automation.update',
  'projectGroup.create',
  'projectGroup.update',
  'repo.setHidden',
  'computer.orcaBot',
  'computer.orcaBots',
  'computer.openOrcaBotSettings',
  'orchestration.send',
  'orchestration.workerStart'
])

const BOT_CONFIG_ALLOWED = new Set([
  'name',
  'agent',
  'launch',
  'avatar',
  'lookAtEpoch',
  'lookAtRevision',
  'avatarColor',
  'avatarOutfit',
  'paused',
  'sidebarOrder',
  'notifications',
  'lookAround',
  'tidyUp'
])

const BOT_CREATE_ALLOWED = new Set(['name', 'agent', 'launch', 'avatar', 'avatarColor'])
const PROJECT_GROUP_FIELDS = new Set([
  'name',
  'isCollapsed',
  'tabOrder',
  'rootProjectOrder',
  'color'
])

export function isWillyIntegrationAction(method: string): boolean {
  return (
    willyOrdinaryOperation(method) === 'external' ||
    isWillyGoogleAction(method) ||
    isWillyAccountSelection(method) ||
    isWillyArtifactAction(method) ||
    isWillyProviderCheck(method) ||
    isWillyEnrollmentMethod(method) ||
    isWillyHostedSetupMethod(method) ||
    method === 'connector.act' ||
    method === 'jira.addIssueComment' ||
    method === 'webhooks.call' ||
    method === 'linear.addIssueComment'
  )
}

export function willyIntegrationArgs(method: string, params: unknown) {
  if (isWillyHostedSetupMethod(method)) {
    return willyHostedSetupArgs(method, params)
  }
  if (isWillyEnrollmentMethod(method)) {
    return (
      willyEnrollmentArgs(method, params) ??
      (method === GOOGLE_PROVIDER_CHECK ? willyProviderCheckArgs(method, params) : undefined)
    )
  }
  if (method === 'jira.addIssueComment') {
    return WillyJiraComment.safeParse(params).data
  }
  if (method === 'webhooks.call') {
    return WillyWebhookCall.safeParse(params).data
  }
  if (method === 'linear.addIssueComment') {
    return WillyLinearComment.safeParse(params).data
  }
  return (
    willyGoogleActionArgs(method, params) ??
    willyAccountSelection(method, params) ??
    willyArtifactArgs(method, params) ??
    willyProviderCheckArgs(method, params) ??
    willySlackPostArgs(method, params)
  )
}

export function willyBusinessRoute(method: string, params: unknown): boolean {
  if (permitsWillyOrdinaryOperation(method, params)) {
    return true
  }
  if (!LOCAL_BUSINESS_METHODS.has(method)) {
    return willyIntegrationArgs(method, params) !== undefined
  }
  if (method === 'orchestration.send' || method === 'orchestration.workerStart') {
    return (
      typeof params === 'object' &&
      params !== null &&
      !('on' in params && params.on !== undefined) &&
      !('onClient' in params && params.onClient !== undefined)
    )
  }
  if (method === 'bots.update') {
    return (
      typeof params === 'object' &&
      params !== null &&
      'updates' in params &&
      typeof params.updates === 'object' &&
      params.updates !== null &&
      Object.keys(params.updates).every((field) => BOT_CONFIG_ALLOWED.has(field))
    )
  }
  if (method === 'bots.create') {
    return (
      typeof params === 'object' &&
      params !== null &&
      Object.keys(params).every((field) => BOT_CREATE_ALLOWED.has(field))
    )
  }
  if (method === 'bots.items.owner.status') {
    return (
      typeof params === 'object' &&
      params !== null &&
      !('comment' in params && params.comment !== undefined)
    )
  }
  if (method === 'bots.fork.rewindChat') {
    return (
      typeof params === 'object' &&
      params !== null &&
      !('resend' in params && params.resend === true)
    )
  }
  if (method === 'bots.fork.continueWithModel' || method === 'bots.fork.switchChatModel') {
    if (
      typeof params !== 'object' ||
      params === null ||
      !('launch' in params) ||
      typeof params.launch !== 'object' ||
      params.launch === null ||
      !('options' in params.launch)
    ) {
      return true
    }
    const options = params.launch.options
    return (
      options === undefined ||
      (typeof options === 'object' &&
        options !== null &&
        Object.keys(options).every((key) => key === 'effort' || key === 'fastMode'))
    )
  }
  if (method === 'automation.update') {
    return (
      typeof params === 'object' &&
      params !== null &&
      'updates' in params &&
      typeof params.updates === 'object' &&
      params.updates !== null &&
      'enabled' in params.updates &&
      typeof params.updates.enabled === 'boolean' &&
      Object.keys(params.updates).length === 1 &&
      !('destination' in params && params.destination !== undefined)
    )
  }
  if (method === 'projectGroup.create') {
    return (
      typeof params === 'object' &&
      params !== null &&
      Object.keys(params).every((key) => key === 'name')
    )
  }
  if (method === 'repo.setHidden') {
    return (
      typeof params === 'object' &&
      params !== null &&
      !('repoHostId' in params && params.repoHostId !== undefined)
    )
  }
  if (method === 'projectGroup.update') {
    return (
      typeof params === 'object' &&
      params !== null &&
      'updates' in params &&
      typeof params.updates === 'object' &&
      params.updates !== null &&
      Object.keys(params.updates).every((key) => PROJECT_GROUP_FIELDS.has(key))
    )
  }
  return true
}
