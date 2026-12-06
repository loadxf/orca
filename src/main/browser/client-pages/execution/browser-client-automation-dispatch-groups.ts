import { BROWSER_CLIENT_AUTOMATION_METHODS } from '../../../../shared/browser/client-hosting/browser-client-automation-protocol'
import type { LazyRpcMethodGroup } from '../../../runtime/rpc/lazy-rpc-method-group'
import { LAZY_BROWSER_RPC_METHOD_GROUPS } from '../../../runtime/rpc/methods/lazy-browser-rpc-method-groups'

const AUTOMATION_METHODS: ReadonlySet<string> = new Set(BROWSER_CLIENT_AUTOMATION_METHODS)

/** The browser groups cut down to the page-automation commands: this dispatcher calls as the window,
 *  so it must reach nothing else even if a caller upstream stopped checking the method. */
export function browserClientAutomationLazyGroups(
  groups: readonly LazyRpcMethodGroup[] = LAZY_BROWSER_RPC_METHOD_GROUPS
): LazyRpcMethodGroup[] {
  return groups.map((group) => ({
    matches: (name) => AUTOMATION_METHODS.has(name) && group.matches(name),
    load: async () => (await group.load()).filter((method) => AUTOMATION_METHODS.has(method.name))
  }))
}
