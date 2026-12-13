import { describe, expect, it } from 'vitest'
import { resolveTerminalDropTargetShell } from './terminal-drop-shell'

describe('resolveTerminalDropTargetShell', () => {
  it('resolves explicit Windows shell families for cmd.exe, PowerShell, and Git Bash panes', () => {
    const winUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
    expect(
      resolveTerminalDropTargetShell({
        activeRuntimeEnvironmentId: null,
        worktreePath: 'C:\\repo',
        connectionId: null,
        userAgent: winUa,
        windowsShell: 'cmd.exe'
      })
    ).toBe('cmd')
    expect(
      resolveTerminalDropTargetShell({
        activeRuntimeEnvironmentId: null,
        worktreePath: 'C:\\repo',
        connectionId: null,
        userAgent: winUa,
        windowsShell: 'powershell.exe'
      })
    ).toBe('powershell')
    expect(
      resolveTerminalDropTargetShell({
        activeRuntimeEnvironmentId: null,
        worktreePath: 'C:\\repo',
        connectionId: null,
        userAgent: winUa,
        windowsShell: 'git-bash',
        gitBashAvailable: true
      })
    ).toBe('posix')
    expect(
      resolveTerminalDropTargetShell({
        activeRuntimeEnvironmentId: null,
        worktreePath: 'C:\\repo',
        connectionId: null,
        userAgent: winUa,
        windowsShell: 'git-bash',
        gitBashAvailable: false
      })
    ).toBe('powershell')
  })
})
