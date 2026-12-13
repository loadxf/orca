import { isTerminalDropWindowsPathLike } from '../../../../../../shared/terminal/input/image-path-paste'
import { isWslUncPath } from '../../../../../../shared/file-access/wsl-paths'
import type { ShellPathTarget } from '../../../../../../shared/shell/launch/shell-path-quoting'
import {
  resolveAvailableWindowsTerminalShell,
  resolveWindowsShellStartupFamily
} from '../../../../../../shared/shell/launch/windows-terminal-shell'
import { isWindowsUserAgent } from '../../../../app-shell/platform/user-agent-platform'

export type TerminalTargetShell = ShellPathTarget

export function getTerminalTargetShellForWorktreePath(worktreePath: string): TerminalTargetShell {
  if (isWslUncPath(worktreePath)) {
    return 'posix'
  }
  return isTerminalDropWindowsPathLike(worktreePath) ? 'windows' : 'posix'
}

export function resolveTerminalDropTargetShell({
  activeRuntimeEnvironmentId,
  worktreePath,
  connectionId,
  userAgent,
  windowsShell,
  gitBashAvailable
}: {
  activeRuntimeEnvironmentId: string | null | undefined
  worktreePath: string | null | undefined
  connectionId: string | null | undefined
  userAgent?: string
  windowsShell?: string | null | undefined
  gitBashAvailable?: boolean
}): TerminalTargetShell {
  if (activeRuntimeEnvironmentId?.trim() && worktreePath) {
    return getTerminalTargetShellForWorktreePath(worktreePath)
  }
  // Why: only a relay-era SSH row still has a connectionId, and its pane cannot accept input.
  if (typeof connectionId === 'string') {
    return 'posix'
  }
  if (worktreePath && isWslUncPath(worktreePath)) {
    return 'posix'
  }
  if (!isWindowsUserAgent(userAgent)) {
    return 'posix'
  }
  const effectiveShell = resolveAvailableWindowsTerminalShell(windowsShell, gitBashAvailable)
  return effectiveShell?.trim() ? resolveWindowsShellStartupFamily(effectiveShell) : 'windows'
}
