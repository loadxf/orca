// Plan 5.2 and 17.1 (A20): a command run through Orca's own dispatcher as the owner.
import { randomUUID } from 'node:crypto'
import type { RpcDispatcher } from '../runtime/rpc/dispatcher'
import { DESKTOP_RPC_CALLER } from '../runtime/rpc/callers/rpc-caller-identity'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../shared/orchestration/orchestration-runtime-capabilities'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'

export type AskCall = (
  method: string,
  params: unknown
) => Promise<{ ok: true; result?: unknown } | { ok: false; message: string }>

const dispatchers = new WeakMap<OrcaRuntimeService, Promise<RpcDispatcher>>()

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
    let dispatcher = dispatchers.get(runtime)
    if (!dispatcher) {
      dispatcher = ownDispatcher(runtime).catch((error: unknown) => {
        dispatchers.delete(runtime)
        throw error
      })
      dispatchers.set(runtime, dispatcher)
    }
    const response = await (
      await dispatcher
    ).dispatch(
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
