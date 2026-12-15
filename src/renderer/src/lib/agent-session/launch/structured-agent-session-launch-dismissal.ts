import {
  readStructuredAgentLaunchRecord,
  writeStructuredAgentLaunchRecord
} from './structured-agent-session-launch-persistence'
import {
  getStructuredLaunchStateBySessionId,
  notifyStructuredLaunchListeners
} from './structured-agent-session-launch-state-store'

/** A person closed a launch's tab before its create answered. The launch runs on and its host
 *  keeps the chat hidden, so drop the reserved place it would open a tab in, now or after a reload. */
export function dismissStructuredAgentSessionLaunchTab(sessionId: string): void {
  const state = getStructuredLaunchStateBySessionId(sessionId)
  if (state) {
    delete state.intent.surfaceAddress
    // Rewrites the saved record from this state, without the address.
    notifyStructuredLaunchListeners(sessionId)
    return
  }
  const record = readStructuredAgentLaunchRecord(sessionId)
  if (record?.surfaceAddress) {
    const { surfaceAddress: _dropped, ...kept } = record
    writeStructuredAgentLaunchRecord(kept)
  }
}
