import { z } from 'zod'
import { ArtifactAccountTarget } from '../rpc-contract/artifacts/artifacts-params'

const expectedAccount = ArtifactAccountTarget
const slug = z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/)
const sourceKey = z.string().min(1).max(32_768)
export const ArtifactCreateScope = z.strictObject({
  expectedAccount,
  sourceKey,
  contentSha256: z.string().regex(/^[a-f0-9]{64}$/),
  fileName: z.string().min(1).max(512),
  contentType: z.enum(['text/html', 'text/markdown']),
  title: z.string().max(512).optional()
})
export const ArtifactDeleteScope = z.strictObject({ expectedAccount, id: slug })
export const ArtifactUnshareScope = z.strictObject({
  expectedAccount,
  sourceKey,
  expectedSlug: slug
})

export const WillyArtifactScopes = [
  z.strictObject({ action: z.literal('artifacts.share'), args: ArtifactCreateScope }),
  z.strictObject({ action: z.literal('artifacts.publish'), args: ArtifactCreateScope }),
  z.strictObject({ action: z.literal('artifacts.delete'), args: ArtifactDeleteScope }),
  z.strictObject({ action: z.literal('artifacts.unshare'), args: ArtifactUnshareScope })
] as const
