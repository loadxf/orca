import { formatBrowserActionEffects } from '../browser/browser-format'
import { prepareComputerCliJsonResult } from '../computer/computer-format'
import type { RuntimeRpcSuccess } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { heldForOwnerMessage } from '../../shared/fork-assistant/assistant-asks'

/** Fork (plan 5.2): a call the owner approves first, raised out of a handler that would read the
 *  command's own result; the handler prints it with `printResult`. */
export class HeldForOwnerStop extends Error {
  constructor(readonly response: RuntimeRpcSuccess<unknown>) {
    super(heldForOwnerMessage(response.result) ?? 'held for the owner')
  }
}

/** The response as it came, or a `HeldForOwnerStop` when the owner approves it first. */
export function stopIfHeld<T>(response: RuntimeRpcSuccess<T>): RuntimeRpcSuccess<T> {
  if (heldForOwnerMessage(response.result) !== null) {
    throw new HeldForOwnerStop(response)
  }
  return response
}

/** Prints a held call's answer as `printResult` does; true when the response was held. */
export function printIfHeld(response: RuntimeRpcSuccess<unknown>, json: boolean): boolean {
  if (heldForOwnerMessage(response.result) === null) {
    return false
  }
  printResult(response, json, () => '')
  return true
}

export function printResult<TResult>(
  response: RuntimeRpcSuccess<TResult>,
  json: boolean,
  formatter: (value: TResult) => string
): void {
  if (json) {
    console.log(JSON.stringify(prepareComputerCliJsonResult(response), null, 2))
    return
  }
  // Fork (plan 5.2): a command the owner approves first prints that, whatever its own format.
  const held = heldForOwnerMessage(response.result)
  console.log(held ?? formatter(response.result) + formatBrowserActionEffects(response.result))
}
