import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { reviewAsks } from './assistant-ask-store'
import { OUTSIDE_CONNECTOR_REPLY_SENT, connectorDraftProcess } from './assistant-draft-connector'
import {
  checkOutsideReply,
  OUTSIDE_DRAFT_RECOVERY,
  OUTSIDE_REPLY_ALREADY_SENT
} from './assistant-draft-mail'

export function unboundOutsideDraft(ask: AssistantAsk): boolean {
  if (ask.method !== 'assistant.outsideReply') {
    return false
  }
  const { params } = ask
  return (
    !ask.origin?.sessionId ||
    !ask.draftTurn ||
    !params ||
    typeof params !== 'object' ||
    !('kind' in params) ||
    (params.kind === 'connector'
      ? !('processId' in params) || params.processId !== connectorDraftProcess
      : params.kind !== 'mail' || !('mailbox' in params) || typeof params.mailbox !== 'string')
  )
}

/** Callers authenticate the scope before any draft, journal or destination read. */
export async function assistantAskReviews(
  runtime: OrcaRuntimeService,
  matches: (ask: AssistantAsk) => boolean,
  audience: 'owner' | 'briefing' = 'owner'
): Promise<AssistantAsk[]> {
  const refusals = new Map(
    await Promise.all(
      reviewAsks()
        .filter(matches)
        .map(async (ask) => {
          let refusal: string | null = null
          if (ask.status !== 'waiting') {
            return [ask.id, refusal] as const
          }
          if (unboundOutsideDraft(ask)) {
            refusal = OUTSIDE_DRAFT_RECOVERY
          } else if (ask.method === 'assistant.outsideReply') {
            const checked = await checkOutsideReply(runtime, ask, 'review')
            refusal =
              checked.ok || (audience === 'owner' && checked.needsHost) ? null : checked.message
          }
          return [ask.id, refusal] as const
        })
    )
  )
  // A claim or another verified reply can arrive while the journal checks are in flight.
  return reviewAsks()
    .filter(matches)
    .flatMap((ask) => {
      if (!refusals.has(ask.id)) {
        return []
      }
      const refusal = refusals.get(ask.id)
      if (
        ask.status === 'waiting' &&
        (refusal === OUTSIDE_REPLY_ALREADY_SENT || refusal === OUTSIDE_CONNECTOR_REPLY_SENT)
      ) {
        return []
      }
      return [refusal ? { ...ask, approvalUnavailable: refusal } : ask]
    })
}
