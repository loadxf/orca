// Plan 5.2 and 17.1 (A20): an approved ask is run once, through Orca's own dispatcher as the owner,
// with the params stored when it was asked. A target that changed since the owner saw the ask is not
// acted on; the assistant can ask again.
import { randomUUID } from 'node:crypto'
import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import type { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { DESKTOP_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../shared/orchestration/orchestration-runtime-capabilities'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { askFirstRule } from './assistant-ask-hold'
import { finishAsk } from './assistant-ask-store'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'

export type AskCall = (
  method: string,
  params: unknown
) => Promise<{ ok: true; result?: unknown } | { ok: false; message: string }>

let dispatcher: RpcDispatcher | null = null

/** Loaded on first use: the dispatcher loads the hold step, which loads this. */
async function ownDispatcher(runtime: OrcaRuntimeService): Promise<RpcDispatcher> {
  const [{ RpcDispatcher }, { DEFAULT_RPC_DISPATCH_CONFIG }] = await Promise.all([
    import('../runtime/rpc/dispatcher'),
    import('../runtime/rpc/methods/eager-rpc-method-registry')
  ])
  return new RpcDispatcher({ runtime, ...DEFAULT_RPC_DISPATCH_CONFIG })
}

/** A call made as the window: the owner's own command. `asChat`: made from that chat, as its own
 *  CLI would say (a chat is named only by its own session, never by `--from`). */
export function ownerCall(runtime: OrcaRuntimeService, asChat?: string): AskCall {
  return async (method, params) => {
    dispatcher ??= await ownDispatcher(runtime)
    const response = await dispatcher.dispatch(
      {
        id: randomUUID(),
        authToken: 'assistant-ask',
        method,
        params,
        // As the CLI sends every orchestration write: its contract and a key for its receipt.
        orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
        orchestrationRequestId: randomUUID(),
        ...(asChat ? { orchestrationCompatibilityEvidence: { agentSessionId: asChat } } : {})
      },
      { caller: DESKTOP_RPC_CALLER }
    )
    return response.ok
      ? { ok: true, result: response.result }
      : { ok: false, message: response.error.message }
  }
}

/** Runs a claimed ask once and records how it went; the line for the asking chat. */
export async function runApprovedAsk(
  ask: AssistantAsk,
  call: AskCall,
  store: ForkStore = getActiveForkStore()
): Promise<string> {
  const rule = askFirstRule(ask.method)
  const changed = await rule
    ?.recheck?.(ask)
    .catch((error: unknown) => `Orca couldn't check it: ${String(error)}`)
  if (changed) {
    finishAsk(ask.id, 'failed', changed, store)
    return `Your owner approved ${ask.id}, but ${changed} It was not done; ask again if it still matters.`
  }
  const result = await (rule?.run ? rule.run(ask) : call(ask.method, ask.params)).catch(
    (error: unknown) => ({ ok: false as const, message: String(error) })
  )
  if (!result.ok) {
    finishAsk(ask.id, 'failed', result.message, store)
    return `Your owner approved ${ask.id} (${ask.summary}), but it failed: ${result.message}`
  }
  finishAsk(ask.id, 'done', 'done', store)
  const line = 'line' in result && typeof result.line === 'string' ? result.line : null
  return line ?? `Your owner approved ${ask.id}: ${ask.summary}. Orca did it.`
}
