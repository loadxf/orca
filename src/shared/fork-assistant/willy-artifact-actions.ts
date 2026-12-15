import { z } from 'zod'
import { ArtifactAccountTarget } from '../rpc-contract/artifacts/artifacts-params'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

const expectedAccount = ArtifactAccountTarget
const slug = lazyZodSchema(() => z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/))
const sourceKey = lazyZodSchema(() => z.string().min(1).max(32_768))
export const ArtifactCreateScope = lazyZodSchema(() =>
  z.strictObject({
    expectedAccount,
    sourceKey,
    contentSha256: z.string().regex(/^[a-f0-9]{64}$/),
    fileName: z.string().min(1).max(512),
    contentType: z.enum(['text/html', 'text/markdown']),
    title: z.string().max(512).optional()
  })
)
export const ArtifactDeleteScope = lazyZodSchema(() =>
  z.strictObject({ expectedAccount, id: slug })
)
export const ArtifactUnshareScope = lazyZodSchema(() =>
  z.strictObject({
    expectedAccount,
    sourceKey,
    expectedSlug: slug
  })
)

export const WillyArtifactScopes = [
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('artifacts.share'), args: ArtifactCreateScope })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('artifacts.publish'), args: ArtifactCreateScope })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('artifacts.delete'), args: ArtifactDeleteScope })
  ),
  lazyZodSchema(() =>
    z.strictObject({ action: z.literal('artifacts.unshare'), args: ArtifactUnshareScope })
  )
] as const
