// The native app always has the menu drawer; only the page asks its shell.
export function useMenuDrawerGrant(): boolean {
  return true
}
