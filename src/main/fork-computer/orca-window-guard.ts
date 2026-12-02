// Decision 40 / plan 10: Orca's computer-control helper never drives an Orca window, this one or another
// Orca on this computer. Otherwise anything allowed to use it could click Orca's own buttons as the
// owner: answer a pairing prompt, approve an ask, change a bot.
import type {
  ComputerActionResult,
  ComputerAppInfo,
  ComputerLaunchAppResult,
  ComputerListWindowsResult,
  ComputerSnapshotResult
} from '../../shared/computer/computer-use-runtime-types'
import { RuntimeClientError } from '../computer/runtime-client-error'
import type { callComputerSidecarAction as callComputerSidecarActionType } from '../computer/sidecar-transport/sidecar-client'

const ORCA_BUNDLE_ID = 'com.stablyai.orca'

export function isOrcaApp(app: Pick<ComputerAppInfo, 'name' | 'bundleId' | 'pid'>): boolean {
  if (app.pid === process.pid) {
    return true
  }
  const bundleId = app.bundleId?.toLowerCase() ?? ''
  return (
    app.name.toLowerCase() === 'orca' ||
    bundleId === 'orca' ||
    bundleId === ORCA_BUNDLE_ID ||
    bundleId.startsWith(`${ORCA_BUNDLE_ID}.`)
  )
}

export function orcaWindowRefusal(): RuntimeClientError {
  return new RuntimeClientError(
    'app_blocked',
    'Orca doesn’t control its own window. Use `orca` commands for what you need from Orca.'
  )
}

/** Before an action: resolve the app the way the helper will, and refuse Orca. */
export async function refuseOrcaTarget(
  params: unknown,
  resolve: (params: { app: string }) => Promise<{ app: ComputerAppInfo }>
): Promise<void> {
  const app =
    typeof params === 'object' && params !== null && 'app' in params ? params.app : undefined
  if (typeof app !== 'string' || app.length === 0) {
    return
  }
  if (isOrcaApp((await resolve({ app })).app)) {
    throw orcaWindowRefusal()
  }
}

type SidecarAction = (method: ActionMethod, params: unknown) => Promise<ComputerActionResult>
type ActionMethod = Parameters<typeof callComputerSidecarActionType>[0]

/** The helper's calls as `computer.*` makes them, each refusing an Orca window first. */
export function guardOrcaWindow(calls: {
  launchApp: (params: unknown) => Promise<ComputerLaunchAppResult>
  listWindows: (params: unknown) => Promise<ComputerListWindowsResult>
  snapshot: (params: unknown) => Promise<ComputerSnapshotResult>
  action: SidecarAction
}) {
  const listWindows = async (params: unknown): Promise<ComputerListWindowsResult> => {
    const listed = await calls.listWindows(params)
    if (isOrcaApp(listed.app)) {
      throw orcaWindowRefusal()
    }
    return listed
  }
  return {
    launchApp: async (params: unknown): Promise<ComputerLaunchAppResult> => {
      const app =
        typeof params === 'object' && params !== null && 'app' in params ? params.app : undefined
      if (typeof app === 'string' && isOrcaApp({ name: app, bundleId: app, pid: -1 })) {
        throw orcaWindowRefusal()
      }
      return await calls.launchApp(params)
    },
    listWindows,
    snapshot: async (params: unknown): Promise<ComputerSnapshotResult> => {
      await refuseOrcaTarget(params, listWindows)
      return await calls.snapshot(params)
    },
    action: async (method: ActionMethod, params: unknown): Promise<ComputerActionResult> => {
      await refuseOrcaTarget(params, listWindows)
      return await calls.action(method, params)
    }
  }
}
