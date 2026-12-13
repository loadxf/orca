import { quotePowerShellLiteral } from './powershell-native-argument'
import { quotePosixShellUnlessPlain } from './shell-argument-quoting'

export type ShellPathTarget = 'posix' | 'windows' | 'powershell' | 'cmd'

const PLAIN_WINDOWS_PATH_RE = /^[a-zA-Z0-9_./@:\\-]+$/
const POWERSHELL_DOUBLE_QUOTE_UNSAFE_RE = /[`$"\u201C\u201D\u201E\r\n]/

// Quote for the receiving shell, not client OS; Windows-to-Linux SSH drops need POSIX escaping.
export function shellEscapePath(path: string, targetShell: ShellPathTarget): string {
  if (targetShell === 'posix') {
    return quotePosixShellUnlessPlain(path)
  }
  if (targetShell === 'cmd') {
    return PLAIN_WINDOWS_PATH_RE.test(path) ? path : quoteCmdPath(path)
  }
  // Leading '@' triggers PowerShell splatting; keep other plain Windows paths bare.
  if (!path.startsWith('@') && PLAIN_WINDOWS_PATH_RE.test(path)) {
    return path
  }
  // Double-quoting stays compatible with cmd.exe and TUI single-quote stripping when no PowerShell-active character is present.
  if (!POWERSHELL_DOUBLE_QUOTE_UNSAFE_RE.test(path)) {
    return `"${path}"`
  }
  return quotePowerShellLiteral(path)
}

function quoteCmdPath(value: string): string {
  // Windows paths cannot contain CR/LF; stripping them prevents command execution if untrusted text reaches cmd.
  const singleLine = value.replace(/[\r\n]+/g, '')
  if (!singleLine) {
    return '""'
  }
  // Inside "...", cmd.exe treats ^&|<>() literally; double quotes/trailing backslashes for CommandLineToArgvW and escape % outside quotes.
  return singleLine
    .split('%')
    .map((part) => {
      if (!part) {
        return ''
      }
      const escaped = part.replace(/(\\*)"/g, '$1$1""').replace(/(\\+)$/, '$1$1')
      return `"${escaped}"`
    })
    .join('^%')
}
