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
const ORCA_EXECUTABLE_NAMES = new Set(['orca', 'orca-ide'])

function isOrcaIdentifier(raw: string): boolean {
  const trimmed = raw.trim().toLowerCase()
  if (!trimmed) {
    return false
  }
  if (
    ORCA_EXECUTABLE_NAMES.has(trimmed) ||
    trimmed === ORCA_BUNDLE_ID ||
    trimmed.startsWith(`${ORCA_BUNDLE_ID}.`)
  ) {
    return true
  }
  const segments = trimmed.replace(/[\\/]+$/, '').split(/[\\/]+/)
  if (
    segments.some(
      (segment, index) =>
        (segment === 'orca.app' || segment === 'orca-ide.app') && segments[index + 1] === 'contents'
    )
  ) {
    return true
  }
  const base = segments.at(-1) ?? ''
  const stem = base.replace(/\.(exe|app|desktop)$/, '')
  return (
    ORCA_EXECUTABLE_NAMES.has(stem) ||
    stem === ORCA_BUNDLE_ID ||
    stem.startsWith(`${ORCA_BUNDLE_ID}.`)
  )
}

export function isOrcaApp(app: Pick<ComputerAppInfo, 'name' | 'bundleId' | 'pid'>): boolean {
  if (app.pid === process.pid) {
    return true
  }
  return isOrcaIdentifier(app.name) || (app.bundleId ? isOrcaIdentifier(app.bundleId) : false)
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
      if (typeof app === 'string' && isOrcaIdentifier(app)) {
        throw orcaWindowRefusal()
      }
      const launched = await calls.launchApp(params)
      if (isOrcaApp(launched.app)) {
        throw orcaWindowRefusal()
      }
      return launched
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
