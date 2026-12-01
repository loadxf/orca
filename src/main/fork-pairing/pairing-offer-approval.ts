// Decision 40: the gate on the owner's pairing offers. It runs in the runtime, which also runs with
// no window (`orca serve`, orcad), so the question itself is supplied by the window's side.
import type {
  PairingCreateOfferParams,
  PairingCreateOfferResult
} from '../../shared/remote-runtime/pairing/pairing-create-offer-contract'
import type { PairingOffersRpcContext } from '../runtime/rpc/core'

/** Null when the person allowed it; otherwise the refusal `orca pair` prints. */
export type PairingOfferApproval = (
  params: PairingCreateOfferParams,
  signal?: AbortSignal
) => Promise<Extract<PairingCreateOfferResult, { available: false }> | null>

/** The owner's offers, each made only once `approval` allows it; no approval leaves them as they are. */
export function withPairingOfferApproval(
  offers: PairingOffersRpcContext | undefined,
  approval: PairingOfferApproval | null,
  signal: AbortSignal | undefined
): PairingOffersRpcContext | undefined {
  if (!offers || !approval) {
    return offers
  }
  return {
    create: async (params, ...creator) =>
      (await approval(params, signal)) ?? offers.create(params, ...creator)
  }
}
