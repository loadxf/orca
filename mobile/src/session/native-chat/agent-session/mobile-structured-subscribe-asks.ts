import {
  type AgentSessionTextAppendCapabilities,
  agentSessionTextAppendRequest
} from '../../../../../src/shared/agent-session/view/live-read/agent-session-text-append'
import {
  AGENT_SESSION_SUGGESTED_REPLIES_RUNTIME_CAPABILITY,
  AGENT_SESSION_TEXT_APPEND_RUNTIME_CAPABILITY,
  AGENT_SESSION_TOOL_OUTPUT_APPEND_RUNTIME_CAPABILITY
} from '../../../../../src/shared/agent-session/capabilities/agent-session-runtime-capabilities'
import {
  readRuntimeStatusProbe,
  recordRuntimeStatusProbe
} from '../../../transport/connection/runtime-status-probe'
import { decodeHostStatusReply, readHostStatusReply } from '../../../query/host-status-query'
import { hostStatusSchema } from '../../../transport/hosts/host-status-reply-schema'
import type { RpcClient } from '../../../transport/rpc/rpc-client-contract'

// This connection's probe, else the status the shell proved (direct hosts only), else the
// connection's status read.
async function hostCapabilities(client: RpcClient): Promise<readonly string[]> {
  let status = readRuntimeStatusProbe(client)
  const shell =
    status === undefined ? hostStatusSchema.safeParse(client.getShellHostStatus?.()) : null
  if (shell?.success) {
    status = shell.data
  } else if (status === undefined) {
    const reply = await readHostStatusReply(client, {
      timeoutMs: 15_000,
      failWhenDisconnected: true
    }).catch(() => null)
    const landed = reply ? decodeHostStatusReply(reply) : null
    if (landed) {
      recordRuntimeStatusProbe(client, landed.status)
    }
    status = landed?.status
  }
  return status?.capabilities ?? []
}

/** Read alongside the hold, so the stream's first open knows what to ask the host for. */
export function mobileStructuredSubscribeAsks(client: RpcClient): {
  textAppend: Promise<AgentSessionTextAppendCapabilities | null>
  suggestedReplies: Promise<boolean>
} {
  const advertised = hostCapabilities(client)
  return {
    textAppend: advertised.then((capabilities) =>
      agentSessionTextAppendRequest({
        textAppend: capabilities.includes(AGENT_SESSION_TEXT_APPEND_RUNTIME_CAPABILITY),
        toolOutputAppend: capabilities.includes(AGENT_SESSION_TOOL_OUTPUT_APPEND_RUNTIME_CAPABILITY)
      })
    ),
    // Asked of every host that sends them; the host's own switch decides whether any are written.
    suggestedReplies: advertised.then((capabilities) =>
      capabilities.includes(AGENT_SESSION_SUGGESTED_REPLIES_RUNTIME_CAPABILITY)
    )
  }
}
