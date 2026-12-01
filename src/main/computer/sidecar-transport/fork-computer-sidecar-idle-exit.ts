// The computer-use sidecar stops once nothing has asked it anything for a while (plan 12.4, P4); the
// next request starts a fresh one, as after a crash.
//
// Why 5 minutes: what the sidecar remembers between requests (snapshots for element indexes, tree-diff
// baselines) expires after 2 minutes, and its PowerShell host already stops after 2 idle minutes, so
// stopping later loses nothing a request could still use.
export const COMPUTER_SIDECAR_IDLE_EXIT_MS = 5 * 60_000

type IdleState = { inFlight: number; timer: NodeJS.Timeout | null }
type StoppableSidecar = { shutdown: () => void }

const states = new WeakMap<StoppableSidecar, IdleState>()

function stateOf(sidecar: StoppableSidecar): IdleState {
  let state = states.get(sidecar)
  if (!state) {
    state = { inFlight: 0, timer: null }
    states.set(sidecar, state)
  }
  return state
}

/** Counts `call` as in flight on `sidecar` until it settles; once none is, `shutdown` runs after the
 *  idle period unless another call starts first. Checked when the timer fires, so a call that is
 *  queued or running is never cut. */
export function keepComputerSidecarWhileBusy<T>(
  sidecar: StoppableSidecar,
  call: Promise<T>,
  idleMs = COMPUTER_SIDECAR_IDLE_EXIT_MS
): Promise<T> {
  const state = stateOf(sidecar)
  if (state.timer) {
    clearTimeout(state.timer)
    state.timer = null
  }
  state.inFlight += 1
  const settled = (): void => {
    state.inFlight -= 1
    if (state.inFlight > 0) {
      return
    }
    state.timer = setTimeout(() => {
      state.timer = null
      if (state.inFlight === 0) {
        sidecar.shutdown()
      }
    }, idleMs)
    // An idle sidecar never keeps the process that owns it alive.
    state.timer.unref?.()
  }
  call.then(settled, settled)
  return call
}
