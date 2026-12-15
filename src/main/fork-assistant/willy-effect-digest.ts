import { createHash } from 'node:crypto'

export function willyEffectDigest(method: string, params: unknown): string {
  if (method === 'github.uploadAttachment' && params && typeof params === 'object') {
    params = Object.fromEntries(Object.entries(params).filter(([key]) => key !== 'uploadId'))
  }
  const canonical = JSON.stringify([method, params], (_key, value: unknown) =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : value
  )
  return createHash('sha256').update(canonical).digest('hex')
}
