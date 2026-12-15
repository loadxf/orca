export type ProviderBrowserCheck = {
  signal: AbortSignal
  beforeEffect: () => void
  open: (url: string) => Promise<void>
}
