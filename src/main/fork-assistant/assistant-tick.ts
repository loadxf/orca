// The assistant's unasked work, on the bots scheduler's minute tick: the nightly review (A43) and the
// gather routines (A47).
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { assistantReviewTick } from './assistant-review'
import { assistantRoutineTick } from './assistant-routines'

let running = false

export function assistantTick(runtime: OrcaRuntimeService): void {
  assistantReviewTick(runtime)
  if (running) {
    return
  }
  running = true
  void assistantRoutineTick(runtime)
    .catch((error: unknown) => console.warn('[assistant] routine tick failed', error))
    .finally(() => {
      running = false
    })
}
