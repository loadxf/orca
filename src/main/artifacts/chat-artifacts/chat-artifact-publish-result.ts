import * as z from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

/** A page a chat published with Claude's Artifact tool, read from its journal tool-call row. */
export type ChatPublishedArtifact = {
  url: string
  title: string
  publishedAt: number
  sessionId: string
}

export type ChatArtifactPublishRead =
  | { kind: 'published'; artifact: ChatPublishedArtifact }
  /** A publish call still running: its result may arrive in a later revision of the same row. */
  | { kind: 'pending' }
  | null

// Only an artifact's own page link; never a type, asset or other claude.ai address.
const ARTIFACT_LINK = /https:\/\/claude\.ai\/(?:code\/)?artifact\/[A-Za-z0-9-]{8,64}/g
const PUBLISH_RESULT = /^\s*(?:Published|Republished|Created|Updated)\b/

const ArtifactToolRow = lazyZodSchema(() =>
  z.object({
    observedAt: z.number().optional(),
    body: z.object({
      kind: z.literal('tool-call'),
      name: z.literal('Artifact'),
      state: z.string().optional(),
      input: z
        .object({
          action: z.string().optional(),
          asset: z.boolean().optional(),
          title: z.string().optional(),
          file_path: z.string().optional(),
          type_url: z.string().optional()
        })
        .optional(),
      output: z.object({ head: z.string().optional() }).optional()
    })
  })
)

function fileTitle(filePath: string | undefined): string | null {
  const name = filePath?.split(/[\\/]/).pop()?.trim()
  return name ? name.replace(/\.[A-Za-z0-9]{1,8}$/, '') || name : null
}

/** The published link in an Artifact tool row; only the link, title and time leave this function. */
export function readChatArtifactPublish(
  sessionId: string,
  payloadJson: string
): ChatArtifactPublishRead {
  let payload: unknown
  try {
    payload = JSON.parse(payloadJson)
  } catch {
    return null
  }
  const row = ArtifactToolRow.safeParse(payload)
  if (!row.success) {
    return null
  }
  const { input, state, output } = row.data.body
  const action = input?.action ?? 'publish'
  if (action !== 'publish' || input?.asset === true) {
    return null
  }
  if (state !== 'completed') {
    return state === 'running' ? { kind: 'pending' } : null
  }
  const head = output?.head ?? ''
  if (!PUBLISH_RESULT.test(head)) {
    return null
  }
  // A publish from a type names the type's link too; the new page's link comes first.
  const url = [...head.matchAll(ARTIFACT_LINK)]
    .map((match) => match[0])
    .find((link) => link !== input?.type_url)
  if (!url) {
    return null
  }
  return {
    kind: 'published',
    artifact: {
      url,
      title: input?.title?.trim() || fileTitle(input?.file_path) || url,
      publishedAt: row.data.observedAt ?? 0,
      sessionId
    }
  }
}

/** Newest first, one entry per link: a republish keeps its link and takes the newest title. */
export function newestDistinctChatArtifacts(
  artifacts: Iterable<ChatPublishedArtifact>,
  limit: number
): ChatPublishedArtifact[] {
  const byUrl = new Map<string, ChatPublishedArtifact>()
  for (const artifact of artifacts) {
    const held = byUrl.get(artifact.url)
    if (!held || artifact.publishedAt > held.publishedAt) {
      byUrl.set(artifact.url, artifact)
    }
  }
  return [...byUrl.values()].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, limit)
}
