import type { ForkStatusSweepArchiveConfirmation } from '../../shared/fork-bots/fork-status-sweep'

export function makeArchiveConfirmation({
  mismatch,
  ...confirmation
}: ForkStatusSweepArchiveConfirmation): ForkStatusSweepArchiveConfirmation {
  return {
    ...confirmation,
    ...(mismatch ? { mismatch } : {})
  }
}
