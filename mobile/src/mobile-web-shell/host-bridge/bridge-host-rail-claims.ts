import type { BridgeHostOptions } from './bridge-host-contract'
import type { BridgeSessionBack } from './bridge-host-back'

/**
 * What the page holds of the shell's side column: the terminal's key rail, carried across a host
 * rebuild beneath a live page, and its header's buttons, held by the screen that draws them.
 */
export function createBridgeHostRailClaims(options: BridgeHostOptions) {
  let railOwner = options.sessionBack?.terminalKeyRailClaim?.inputOwner
  let railClaimed = options.sessionBack?.terminalKeyRailClaim !== undefined
  const reportTerminal: NonNullable<BridgeHostOptions['onTerminalKeyRailClaim']> = (
    claimed,
    inputOwner,
    toolbar
  ) => {
    railClaimed = claimed
    railOwner = claimed ? inputOwner : undefined
    options.onTerminalKeyRailClaim?.(claimed, inputOwner, toolbar)
  }
  return {
    reportTerminal,
    // A document starting or ending holds neither; one still showing them claims again on `init`.
    drop: () => {
      reportTerminal(false)
      options.onHeaderRailClaim?.(null)
      options.onPageBarRailClaim?.(null, null)
    },
    holdsTerminalKeys: (inputOwner?: string) => railClaimed && inputOwner === railOwner,
    retained: (): Partial<BridgeSessionBack> =>
      railClaimed ? { terminalKeyRailClaim: { inputOwner: railOwner } } : {}
  }
}
