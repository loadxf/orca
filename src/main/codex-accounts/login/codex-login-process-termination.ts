import { runProcess } from '@orca/process-host'
import { windowsSystem32Binary } from '@orca/process-host/windows-system-binary'
import type { WindowsHostInteractiveLoginSpawn } from '../../providers/shell-launch/windows/windows-interactive-login-spawn'
import { admitSelfInitiatedTreeKill } from '../../pty/process-retirement/own-chromium-tree-kill-guard'
import type { CodexLoginChild } from './codex-login-session'

const WINDOWS_LOGIN_TREE_KILL_TIMEOUT_MS = 5_000

export async function killCodexLoginProcessTree(
  child: CodexLoginChild,
  interactiveLogin?: WindowsHostInteractiveLoginSpawn | null
): Promise<void> {
  const pid = (await interactiveLogin?.waitForTerminationPid?.()) ?? child.pid
  if (
    process.platform === 'win32' &&
    typeof pid === 'number' &&
    (child.exitCode ?? child.signalCode) === null &&
    // Record only attempted kills; Electron-owned PIDs fall back to a direct signal.
    admitSelfInitiatedTreeKill({
      pid,
      site: 'codex-account-login-teardown',
      scope: 'win-taskkill-tree'
    })
  ) {
    // Kill descendants too: their Windows file handles can block post-login home operations.
    const stopped = await runProcess({
      program: windowsSystem32Binary('taskkill.exe'),
      args: ['/pid', String(pid), '/t', '/f'],
      timeoutMs: WINDOWS_LOGIN_TREE_KILL_TIMEOUT_MS,
      maxOutputBytes: 1_024
    }).catch(() => null)
    if (stopped?.code === 0 && !stopped.timedOut) {
      return
    }
  }
  child.kill()
}
