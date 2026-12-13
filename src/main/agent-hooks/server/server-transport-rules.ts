import type { ServerResponse } from 'node:http'
import { track } from '../../telemetry/client'
import type { AgentHookAttributionDiagnostics } from '../../../shared/agent-hook-listener/state/agent-hook-attribution-diagnostics'

/** Keep unattributed hook deliveries visible in telemetry without rejecting the request. */
export function trackEmptyPaneKeyHook(
  body: unknown,
  diagnostics: AgentHookAttributionDiagnostics
): void {
  if (typeof body !== 'object' || body === null) {
    return
  }
  const paneKey = 'paneKey' in body ? body.paneKey : undefined
  if (typeof paneKey === 'string' && paneKey.trim().length > 0) {
    return
  }
  if (diagnostics.shouldReport('empty_pane_key')) {
    track('agent_hook_unattributed', { reason: 'empty_pane_key' })
  }
}

/** Accept only origin-form request targets; reject scheme-relative or unparseable URLs before routing. */
export function parseHookRequestPathname(rawUrl: string | undefined): string | null {
  const url = rawUrl ?? '/'
  if (!url.startsWith('/') || url.startsWith('//')) {
    return null
  }
  try {
    return new URL(url, 'http://127.0.0.1').pathname
  } catch {
    return null
  }
}

export function endHookResponse(res: ServerResponse, statusCode: number): void {
  if (!res.headersSent) {
    res.writeHead(statusCode)
  }
  if (!res.writableEnded) {
    res.end()
  }
}
