import type { StructuredAgentSessionAttachContext } from '../acquisition/structured-agent-session-attach-context'
import type { StructuredAgentSessionAttachLock } from '../acquisition/structured-agent-session-attach-lock'
import { continuingStructuredAgentSessionCompilerPermission } from '../delivery/structured-agent-session-handing-over'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import {
  agentChatPermissionModes,
  savedChatPermissionMode
} from '../../../../shared/agent-launch/permissions/agent-chat-permission-support'
import type { AgentChatPermissionChoice } from '../../../../shared/agent-launch/permissions/agent-chat-permission-mode'
import type { StructuredAgentSessionHostDeps } from '../host/structured-agent-session-host-types'
import type { AttachFlowInput } from '../acquisition/structured-agent-session-attach-flow'
import { prepareOutsideAssistantProviderContext } from '../../../fork-assistant/assistant-outside-owner-context'
import { keptRunningProviderRelayPid } from '../../../provider-relay/app-provider-relays'
import { retireKeptProviderForFreshContext } from '../../../provider-relay/provider-relay-chat-drop'

/** null for unregistered agents or agents without permission modes. */
export async function structuredAgentSessionLaunchPermission(
  deps: Pick<StructuredAgentSessionHostDeps, 'agents' | 'toolFreeSession'>,
  record: Pick<AgentSessionRecord, 'sessionId' | 'provider' | 'permissionMode'>
): Promise<AgentChatPermissionChoice | null> {
  return structuredAgentSessionImmediatePermission(deps, record)
}

/** A synchronous admission read for providers whose modes need no model-catalog evidence. */
export function structuredAgentSessionImmediatePermission(
  deps: Pick<StructuredAgentSessionHostDeps, 'agents' | 'toolFreeSession'>,
  record: Pick<AgentSessionRecord, 'sessionId' | 'provider' | 'permissionMode'>
): AgentChatPermissionChoice | null {
  const support = agentChatPermissionModes(record.provider)
  if (!support || !deps.agents.definition(record.provider)) {
    return null
  }
  // A tool-free run's child asks whatever the chat chose; reading the chat's mode would replace it.
  return deps.toolFreeSession?.(record.sessionId)
    ? 'ask'
    : savedChatPermissionMode(support, record.permissionMode)
}

/** Only the exact live, positively unwritten input pins its acquisition compiler to Auto. */
export function structuredAgentSessionInputCompilerPermission(
  journal: Parameters<typeof continuingStructuredAgentSessionCompilerPermission>[0] | undefined,
  startedFor?: string
): 'auto' | undefined {
  return journal && startedFor
    ? continuingStructuredAgentSessionCompilerPermission(journal, startedFor)
    : undefined
}

/** Read the live continuation at invocation, before ordinary asynchronous launch resolution. */
export function structuredAgentSessionAttachLaunch(
  context: Pick<StructuredAgentSessionAttachContext, 'deps' | 'sessions' | 'now'>,
  options: { startedFor?: string },
  lock: Pick<StructuredAgentSessionAttachLock, 'wait' | 'commit'>
): Pick<AttachFlowInput, 'launchPermissionMode' | 'prepareProviderContext'> {
  return {
    launchPermissionMode: async (record) =>
      structuredAgentSessionInputCompilerPermission(
        context.sessions.get(record.sessionId)?.journal,
        options.startedFor
      ) ??
      (await lock.wait(structuredAgentSessionLaunchPermission(context.deps, record))) ??
      undefined,
    prepareProviderContext: (record) =>
      lock.commit(() =>
        prepareOutsideAssistantProviderContext(
          context.deps.store,
          record,
          context.sessions.get(record.sessionId)?.journal,
          options.startedFor,
          context.now(),
          () => keptRunningProviderRelayPid(record.sessionId) !== null,
          () => retireKeptProviderForFreshContext(record)
        )
      )
  }
}
