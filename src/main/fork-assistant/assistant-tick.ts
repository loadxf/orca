// The assistant's unasked work, on the bots scheduler's minute tick: the nightly review (A43), the
// gather routines (A47), and telling the owner of a new routine that runs it (A49).
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { assistantReviewTick } from './assistant-review-night'
import { assistantRoutineTick } from './assistant-routines'
import { noticeNewRoutines } from './assistant-routine-notice'

let running = false

export function assistantTick(runtime: OrcaRuntimeService): void {
  assistantReviewTick(runtime)
  noticeNewRoutines(runtime)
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
