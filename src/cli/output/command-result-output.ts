import { formatBrowserActionEffects } from '../browser/browser-format'
import { prepareComputerCliJsonResult } from '../computer/computer-format'
import type { RuntimeRpcSuccess } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { heldForOwnerMessage } from '../../shared/fork-assistant/assistant-asks'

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
