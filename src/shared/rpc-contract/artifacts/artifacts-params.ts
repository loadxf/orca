import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import {
  ARTIFACT_MAX_CONTENT_BYTES,
  ARTIFACT_MAX_REQUEST_BYTES,
  artifactContentByteLength,
  artifactWriteRequestByteLength
} from '../../artifacts/artifacts'

export const CloudOptions = {
  apiUrl: z.string().max(2_048).optional(),
  authToken: z.string().max(16_384).optional()
}

export const ArtifactAccountTarget = lazyZodSchema(() =>
  z.strictObject({ profileId: z.string().min(1).max(128), organizationId: z.string().max(128) })
)
export type ArtifactAccountTarget = z.output<typeof ArtifactAccountTarget>

export const ListOptions = lazyZodSchema(() =>
  z.object({
    ...CloudOptions,
    cursor: z.string().min(1).max(2_048).optional()
  })
)

// A paired phone only pages through the desktop's own list; it never names the API or a token.
export const MobileListOptions = lazyZodSchema(() =>
  z.object({ cursor: z.string().min(1).max(2_048).optional() }).strict()
)

export const SourceRequest = lazyZodSchema(() =>
  z.object({
    sourceKey: z.string().min(1).max(32_768),
    expectedAccount: ArtifactAccountTarget.optional(),
    expectedSlug: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,256}$/)
      .optional(),
    ...CloudOptions
  })
)

export const WriteRequest = lazyZodSchema(() =>
  z
    .object({
      sourceKey: z.string().min(1).max(32_768),
      content: z
        .string()
        .min(1)
        .max(ARTIFACT_MAX_CONTENT_BYTES)
        .refine((content) => artifactContentByteLength(content) <= ARTIFACT_MAX_CONTENT_BYTES, {
          message: 'Artifact content exceeds the 10 MiB limit.'
        }),
      contentType: z.enum(['text/html', 'text/markdown']),
      fileName: z.string().min(1).max(512),
      title: z.string().max(512).optional(),
      expectedAccount: ArtifactAccountTarget.optional(),
      ...CloudOptions
    })
    .refine((request) => artifactWriteRequestByteLength(request) <= ARTIFACT_MAX_REQUEST_BYTES, {
      message: 'Artifact request exceeds the supported size.'
    })
)

export const ArtifactsDeleteParams = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1),
    expectedAccount: ArtifactAccountTarget.optional(),
    ...CloudOptions
  })
)
