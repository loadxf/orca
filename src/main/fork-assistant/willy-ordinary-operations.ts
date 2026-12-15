import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import type { WillyExactBusinessMethod } from '../../shared/fork-assistant/willy-exact-business-methods'

import { willyOrdinaryOperation } from './willy-ordinary-catalog'

const protectedSettings = new Set([
  'agentDefaultArgs',
  'agentDefaultEnv',
  'botsEnabled',
  'codexShareHistoryAcrossAccounts',
  'nativeChatPermissionMode',
  'nativeChatInheritShellEnvironment',
  'nativeChatShellEnvironmentVariables',
  'prBotAuthorOverrides'
])

const protectedProjectSettings = new Set([
  'agentWorkspaceTrust',
  'browserProfileId',
  'editorFormatter',
  'ghAccount',
  'hookSettings',
  'projectGroupId',
  'setupAgentStartupPolicy',
  'symlinkPaths'
])

const workspaceLaunchFields = new Set([
  'approvedSetupHash',
  'approvedSetupHashes',
  'agentLaunchMode',
  'startupCommand',
  'startupEnv',
  'startupLaunchConfig',
  'startupCommandDelivery',
  'startupAgent',
  'startupPrompt',
  'startupDraft',
  'startupAgentArgs',
  'startupSessionOptions',
  'startupLaunchPreferences',
  'launchSource',
  'linkedTaskSourceContext'
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasChanges(settings: Record<string, unknown>, keys: ReadonlySet<string>): boolean {
  return Object.keys(settings).some((key) => settings[key] !== undefined && keys.has(key))
}

function plainHttps(value: unknown): boolean {
  if (typeof value !== 'string') {
    return false
  }
  const url = URL.parse(value)
  return Boolean(
    url && url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
  )
}

export function permitsWillyOrdinaryOperation(method: string, params: unknown): boolean {
  if (method === 'orcaAccount.signOut' || method === 'bots.composio.removeKey') {
    return params == null || isRecord(params)
  }
  if (!willyOrdinaryOperation(method) || !isRecord(params)) {
    return false
  }
  if (method === 'settings.update') {
    return !hasChanges(params, protectedSettings)
  }
  if (method === 'bots.tools.setHostMcpServers') {
    return params.enabled === false
  }
  if (method === 'plugins.setEnabled') {
    return params.enabled === false
  }
  if (method === 'google.disconnect') {
    return params.revoke !== true && typeof params.account === 'string'
  }
  if (method === 'github.uploadAttachment') {
    return (
      typeof params.contentSha256 === 'string' &&
      isRecord(params.target) &&
      params.target.wakeWslDistro !== true &&
      (params.target.kind === 'slug' ||
        (typeof params.target.repo === 'string' && params.target.repo.startsWith('id:')))
    )
  }
  if (method === 'jira.addIssueComment' || method === 'linear.addIssueComment') {
    return params.expectedAccountId === undefined && params.expectedCredentialRevision === undefined
  }
  if (method.startsWith('files.')) {
    return (
      params.recursive !== true &&
      params.expectedSshTargetId === undefined &&
      params.expectedExecutionHostId === LOCAL_EXECUTION_HOST_ID
    )
  }
  if (
    method === 'bots.tools.add' ||
    method === 'bots.tools.update' ||
    method === 'mcpServers.add' ||
    method === 'mcpServers.update'
  ) {
    return (
      isRecord(params.config) &&
      plainHttps(params.config.url) &&
      Array.isArray(params.config.headers) &&
      params.config.headers.length === 0
    )
  }
  if (method === 'repo.clone' || method === 'projectHostSetup.clone') {
    if (!plainHttps(params.url)) {
      return false
    }
  }
  if (method === 'connector.act') {
    const args = params.args
    return (
      params.expectedSender === undefined &&
      isRecord(args) &&
      (params.verb === 'post' || params.verb === 'reply' || params.verb === 'react') &&
      args.upload === undefined &&
      args.stage !== true
    )
  }
  if (method.startsWith('artifacts.')) {
    return (
      params.apiUrl === undefined &&
      params.authToken === undefined &&
      params.expectedAccount === undefined &&
      params.expectedSlug === undefined
    )
  }
  if (method === 'worktree.restore') {
    return params.setupDecision !== 'run'
  }
  if (method === 'folderWorkspace.create' || method === 'folderWorkspace.update') {
    const input = method === 'folderWorkspace.update' ? params.updates : params
    return (
      isRecord(input) &&
      !input.connectionId &&
      input.runHooks !== true &&
      input.setupDecision !== 'run' &&
      !hasChanges(input, workspaceLaunchFields)
    )
  }
  if (method === 'projectGroup.updateMany') {
    return (
      Array.isArray(params.mutations) &&
      params.mutations.every(
        (mutation: unknown) =>
          isRecord(mutation) && permitsWillyOrdinaryOperation('projectGroup.update', mutation)
      )
    )
  }
  if (method === 'settings.mutateAgentLaunch') {
    return (
      params.type === 'default' ||
      params.type === 'availability' ||
      (params.type === 'launch-choices' &&
        params.userArgs === undefined &&
        isRecord(params.patch) &&
        params.patch.permissionMode === undefined &&
        (params.patch.options === undefined ||
          (isRecord(params.patch.options) &&
            Object.keys(params.patch.options).every(
              (key) => key === 'effort' || key === 'fastMode'
            ))))
    )
  }
  if (method === 'repo.update' || method === 'project.update') {
    return isRecord(params.updates) && !hasChanges(params.updates, protectedProjectSettings)
  }
  if (method === 'automation.create' || method === 'automation.update') {
    const input = method === 'automation.update' ? params.updates : params
    return (
      params.destination === undefined &&
      isRecord(input) &&
      input.on === undefined &&
      input.sourceContext === undefined &&
      input.googleRules === undefined &&
      input.extraAgentArgs === undefined &&
      input.launchSetupPatch === undefined &&
      input.setupTrustHash === undefined &&
      input.setupDecision !== 'run'
    )
  }
  if (method.startsWith('projectHostSetup.')) {
    return params.hostId === LOCAL_EXECUTION_HOST_ID && params.connectionId === undefined
  }
  if (method === 'projectGroup.create' || method === 'projectGroup.update') {
    const group = method === 'projectGroup.update' ? params.updates : params
    return (
      isRecord(group) &&
      group.connectionId === undefined &&
      (group.executionHostId === undefined || group.executionHostId === LOCAL_EXECUTION_HOST_ID) &&
      (group.createdFrom === undefined || group.createdFrom === 'manual') &&
      !hasChanges(group, protectedProjectSettings)
    )
  }
  return true
}

export function explicitBusinessTarget(method: WillyExactBusinessMethod, params: unknown): boolean {
  if (!isRecord(params)) {
    return false
  }
  if (method === 'orcaAccount.signOut') {
    return typeof params.profileId === 'string'
  }
  if (method === 'github.uploadAttachment') {
    return isRecord(params.target) && params.target.kind === 'slug'
  }
  if (method === 'bots.composio.removeKey') {
    return typeof params.project === 'string' && typeof params.alsoEvents === 'boolean'
  }
  if (method === 'bots.composio.declineKey') {
    return typeof params.promptId === 'string'
  }
  if (method.startsWith('files.')) {
    return typeof params.worktree === 'string' && params.worktree.startsWith('id:')
  }
  if (method.startsWith('bots.memory.')) {
    return typeof params.botId === 'string' && params.botId !== ''
  }
  if (method.startsWith('folderWorkspace.')) {
    return params.requireUniqueId === true
  }
  if (method.startsWith('repo.')) {
    return typeof params.repo === 'string' && params.repo.startsWith('id:')
  }
  return true
}
