// The native app always has the computer's settings screen; only the page asks its shell.
export function useComputerSettingsGrant(): boolean {
  return true
}
