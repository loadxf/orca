const CLIENT_IDENTITY_PARAM_FIELDS = ['client', 'mobileClient'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Translate only explicit client identity fields; global replacement leaks the delegated host token into arbitrary params.
export function rewriteRelayedClientIdentityParams(
  params: unknown,
  method: unknown,
  phoneDesktopToken: string,
  phoneHostToken: string
): unknown {
  if (!isRecord(params) || phoneDesktopToken.length === 0) {
    return params
  }
  let next: Record<string, unknown> | null = null
  for (const field of CLIENT_IDENTITY_PARAM_FIELDS) {
    const identity = params[field]
    if (isRecord(identity) && identity.id === phoneDesktopToken) {
      next ??= { ...params }
      next[field] = { ...identity, id: phoneHostToken }
    }
  }
  const suffix = `:${phoneDesktopToken}`
  if (
    method === 'terminal.unsubscribe' &&
    typeof params.subscriptionId === 'string' &&
    params.subscriptionId.length > suffix.length &&
    params.subscriptionId.endsWith(suffix)
  ) {
    next ??= { ...params }
    next.subscriptionId = `${params.subscriptionId.slice(0, -suffix.length)}:${phoneHostToken}`
  }
  return next ?? params
}
