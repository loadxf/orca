// Electron-free and SQLite-free: the main-process client and the reader worker both import it.

import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

/** A chat-published page as a paired client lists it: links and names only. */
export type ChatArtifactListing = {
  url: string
  title: string
  publishedAt: number
  /** The chat that published it; null once the chat is gone from this computer. */
  chat: {
    sessionId: string
    name: string | null
    workspaceId: string
    executionHostId: string
  } | null
}

/** A journal row's rowid and identity; rowids alone are reused after a rewind deletes the top rows. */
type IndexedRow = { id: number; ident: string }

/** What the journal scan has seen, kept by main between reads so a worker restart loses nothing. */
export type ChatArtifactIndexState = {
  dbPath: string
  /** Every row through this rowid has been read once. */
  scannedThrough: number
  /** The row at `scannedThrough`; if it is gone or replaced, rows were rewound and reused. */
  scannedThroughIdent: string | null
  /** Publish calls still running; their row is rewritten in place when the result lands. */
  pending: IndexedRow[]
  found: (IndexedRow & {
    artifact: { url: string; title: string; publishedAt: number; sessionId: string }
  })[]
}

export type ChatArtifactIndexRead = {
  state: ChatArtifactIndexState
  listing: ChatArtifactListing[]
}

const listingSchema = lazyZodSchema(() =>
  z.object({
    url: z.string(),
    title: z.string(),
    publishedAt: z.number(),
    chat: z
      .object({
        sessionId: z.string(),
        name: z.string().nullable(),
        workspaceId: z.string(),
        executionHostId: z.string()
      })
      .nullable()
  })
)

const readSchema = lazyZodSchema(() =>
  z.object({
    state: z.object({
      dbPath: z.string(),
      scannedThrough: z.number(),
      scannedThroughIdent: z.string().nullable(),
      pending: z.array(z.object({ id: z.number(), ident: z.string() })),
      found: z.array(
        z.object({
          id: z.number(),
          ident: z.string(),
          artifact: z.object({
            url: z.string(),
            title: z.string(),
            publishedAt: z.number(),
            sessionId: z.string()
          })
        })
      )
    }),
    listing: z.array(listingSchema)
  })
)

export function parseChatArtifactIndexRead(value: unknown): ChatArtifactIndexRead | null {
  const parsed = readSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/** An unanswered read lists nothing and leaves main's index as it was. */
export function chatArtifactIndexReadFailure(): ChatArtifactIndexRead | null {
  return null
}
