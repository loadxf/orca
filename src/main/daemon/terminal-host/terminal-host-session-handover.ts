import { spawnProcess } from '@orca/process-host'
import type { ClaimedAgentPtyOwnerRegistry } from '../../../shared/agent-session/lifecycle/leases/claimed-agent-pty-owner'
import { endSubprocessStdin } from '../../../shared/process-streams/subprocess-stdin-write'
import type { Session } from '../sessions/session'
import { getSessionSpawnPaneKey } from './terminal-host-session-listing'

/** Transfers all live Unix PTY master FDs to a target `orca-terminal-host` via SCM_RIGHTS without killing children. */
export async function exportTerminalHostSessions(
  sessions: Map<string, Session>,
  targetSocketPath: string,
  targetToken: string,
  senderBinPath?: string,
  agentSessionOwners?: ClaimedAgentPtyOwnerRegistry
): Promise<{ exported: number; sessionIds: string[] }> {
  if (process.platform === 'win32') {
    throw new Error('Live PTY FD handover is only supported on Unix')
  }
  if (!senderBinPath) {
    throw new Error('missing senderBinPath for Node live PTY handover')
  }
  const prepared: { session: Session; fd: number; meta: Record<string, unknown> }[] = []
  const paused: Session[] = []
  try {
    for (const session of sessions.values()) {
      const fd = session.getMasterFd()
      if (fd === null) {
        continue
      }
      session.pauseProducer()
      paused.push(session)
      await session.flushParsedWrites()
      const snap = session.getSnapshot()
      const size = session.getAppliedSize() ?? { cols: snap?.cols ?? 80, rows: snap?.rows ?? 24 }
      const agentOwners = agentSessionOwners?.listForPty(session.sessionId) ?? []
      prepared.push({
        session,
        fd,
        meta: {
          sessionId: session.sessionId,
          incarnationId: session.incarnationId,
          pid: session.pid,
          cols: size.cols,
          rows: size.rows,
          createdAt: Date.now(),
          cwd: snap?.cwd ?? session.getCwd(),
          launchAgent: session.launchAgent,
          paneKey: getSessionSpawnPaneKey(session),
          launchNote: null,
          snapshotAnsi: snap?.snapshotAnsi ?? '',
          scrollbackAnsi: snap?.scrollbackAnsi ?? '',
          rehydrateSequences: snap?.rehydrateSequences ?? '',
          outputSequence: snap?.outputSequence ?? 0,
          agentOwners
        }
      })
    }
    if (prepared.length === 0) {
      return { exported: 0, sessionIds: [] }
    }
    const manifest = prepared.map((item, idx) => ({
      fd: 3 + idx,
      ...item.meta
    }))
    const stdio: ('pipe' | number)[] = ['pipe', 'pipe', 'pipe', ...prepared.map((p) => p.fd)]
    await new Promise<void>((resolve, reject) => {
      let settled = false
      const settle = (finish: () => void): void => {
        if (settled) {
          return
        }
        settled = true
        finish()
      }
      const helper = spawnProcess({
        program: senderBinPath,
        args: [
          '--send-handover',
          '--target-socket',
          targetSocketPath,
          '--target-token',
          targetToken
        ],
        stdio
      })
      let stderr = ''
      helper.stdout?.on('error', () => {})
      helper.stdout?.resume()
      helper.stderr?.on('error', () => {})
      helper.stderr?.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8')
      })
      helper.once('error', (error) => settle(() => reject(error)))
      helper.once('close', (code) => {
        settle(() => {
          if (code === 0) {
            resolve()
          } else {
            reject(new Error(`handover helper exited with code ${code}: ${stderr.trim()}`))
          }
        })
      })
      // Keep an error listener on stdin across multiple broken-pipe events; helper close/error owns rejection.
      helper.stdin?.on('error', () => {})
      endSubprocessStdin(helper.stdin, JSON.stringify(manifest))
    })
  } catch (error) {
    for (const session of paused) {
      session.resumeProducer()
    }
    throw error
  }
  const sessionIds: string[] = []
  for (const item of prepared) {
    sessionIds.push(item.session.sessionId)
    sessions.delete(item.session.sessionId)
    agentSessionOwners?.release(item.session.sessionId)
    item.session.finishHandover()
  }
  return { exported: sessionIds.length, sessionIds }
}
