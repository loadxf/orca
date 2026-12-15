// Plan 5.2 and 17.1 (A20): an approved ask is run once, through Orca's own dispatcher as the owner,
// with the params stored when it was asked. A target that changed since the owner saw the ask is not
// acted on; the assistant can ask again.
import type { AssistantAsk } from '../../shared/fork-assistant/assistant-asks'
import { askFirstRule } from './assistant-ask-hold'
import { ASK_CHECK_OUTCOME, finishAsk } from './assistant-ask-store'
import type { AskCall } from './assistant-owner-call'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { SOUL_PROPOSAL_METHOD } from './assistant-soul-approval'
import { DELEGATION_CONTROL_PROPOSAL } from '../../shared/fork-assistant/delegation-control-approval'

/** Runs a claimed ask once and records how it went; the line for the asking chat. */
export async function runApprovedAsk(
  ask: AssistantAsk,
  call: AskCall,
  store: ForkStore = getActiveForkStore()
): Promise<string> {
  if (ask.method === SOUL_PROPOSAL_METHOD || ask.method === DELEGATION_CONTROL_PROPOSAL) {
    const message = 'This proposal requires exact approval in the main Orca window.'
    finishAsk(ask.id, 'failed', message, store)
    return message
  }
  try {
    // A restarted host must know that this effect could have started.
    await store.flush()
  } catch {
    const line =
      'Orca could not save the approval. Nothing was sent or run. Review the request again.'
    finishAsk(ask.id, 'waiting', line, store, false)
    return line
  }
  const rule = askFirstRule(ask.method)
  let changed: string | null | undefined
  try {
    changed = await rule?.recheck?.(ask, call)
  } catch {
    const line =
      'Orca could not check the request. Nothing was sent or run. Review it again when the host is available.'
    finishAsk(ask.id, 'waiting', line, store, false)
    return line
  }
  if (changed) {
    finishAsk(ask.id, 'failed', changed, store, false)
    return `Your owner approved ${ask.id}, but ${changed} It was not done; ask again if it still matters.`
  }
  const result = await (rule?.run ? rule.run(ask) : call(ask.method, ask.params)).catch(() => ({
    ok: false as const,
    message: ASK_CHECK_OUTCOME,
    uncertain: true as const
  }))
  if (!result.ok) {
    if ('preEffect' in result && result.preEffect) {
      finishAsk(
        ask.id,
        result.preEffect === 'retry' ? 'waiting' : 'failed',
        result.message,
        store,
        false
      )
      return result.message
    }
    if ('uncertain' in result && result.uncertain) {
      finishAsk(ask.id, 'interrupted', result.message, store, false)
      return result.message
    }
    finishAsk(ask.id, 'failed', result.message, store)
    return `Your owner approved ${ask.id} (${ask.summary}), but it failed: ${result.message}`
  }
  finishAsk(ask.id, 'done', 'done', store)
  const line = 'line' in result && typeof result.line === 'string' ? result.line : null
  return line ?? `Your owner approved ${ask.id}: ${ask.summary}. Orca did it.`
}
