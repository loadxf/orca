import { createHash } from 'node:crypto'
import {
  ArtifactCreateScope,
  ArtifactDeleteScope,
  ArtifactUnshareScope
} from '../../shared/fork-assistant/willy-artifact-actions'

export function isWillyArtifactAction(method: string): boolean {
  return (
    method === 'artifacts.share' ||
    method === 'artifacts.publish' ||
    method === 'artifacts.delete' ||
    method === 'artifacts.unshare'
  )
}

export function willyArtifactArgs(method: string, params: unknown) {
  if (!params || typeof params !== 'object' || !isWillyArtifactAction(method)) {
    return undefined
  }
  const args = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined))
  if (method === 'artifacts.delete') {
    return ArtifactDeleteScope.safeParse(args).data
  }
  if (method === 'artifacts.unshare') {
    return ArtifactUnshareScope.safeParse(args).data
  }
  const { content, ...metadata } = args
  if (typeof content !== 'string') {
    return undefined
  }
  return ArtifactCreateScope.safeParse({
    ...metadata,
    contentSha256: createHash('sha256').update(content).digest('hex')
  }).data
}
