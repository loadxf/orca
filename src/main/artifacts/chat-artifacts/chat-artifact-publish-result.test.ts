import { describe, expect, it } from 'vitest'
import {
  newestDistinctChatArtifacts,
  readChatArtifactPublish
} from './chat-artifact-publish-result'

function row(observedAt: number, body: Record<string, unknown>): string {
  return JSON.stringify({ observedAt, body: { kind: 'tool-call', name: 'Artifact', ...body } })
}

describe('chat-published artifact links', () => {
  it('keeps only published page links, newest first, one per link', () => {
    const published = readChatArtifactPublish(
      's1',
      row(10, {
        state: 'completed',
        input: { action: 'publish', file_path: 'C:\\work\\scratchpad\\slab-blueprint.html' },
        output: {
          head: 'Published C:\\work\\scratchpad\\slab-blueprint.html at https://claude.ai/artifact/QRuzCBpxRvsrtgQNVG6ekw (Version 1)'
        }
      })
    )
    const fromType = readChatArtifactPublish(
      's2',
      row(20, {
        state: 'completed',
        input: {
          action: 'publish',
          title: 'Build plan',
          type_url: 'https://claude.ai/artifact/Rp9naXUCj2xozpUkyQy19W'
        },
        output: {
          head: 'Created a new Artifact at https://claude.ai/artifact/Doe5pNMcHUMBasKh17F7qR (version 1) from the Artifact type https://claude.ai/artifact/Rp9naXUCj2xozpUkyQy19W.'
        }
      })
    )
    const republished = readChatArtifactPublish(
      's1',
      row(30, {
        state: 'completed',
        input: { title: 'Slab blueprint v2' },
        output: {
          head: 'Published at https://claude.ai/artifact/QRuzCBpxRvsrtgQNVG6ekw (Version 2)'
        }
      })
    )
    // A quickstart lists type links and a read names another page; neither is a publish.
    expect(
      readChatArtifactPublish(
        's1',
        row(40, {
          state: 'completed',
          input: { action: 'quickstart' },
          output: {
            head: 'Quickstart. publish with `type_url`: "https://claude.ai/artifact/GZLZthZ2sQjn7T16skfdeF"'
          }
        })
      )
    ).toBeNull()
    expect(
      readChatArtifactPublish(
        's1',
        row(50, {
          state: 'completed',
          input: { action: 'publish' },
          output: {
            head: 'Refused: https://claude.ai/artifact/GZLZthZ2sQjn7T16skfdeF needs a read first'
          }
        })
      )
    ).toBeNull()
    expect(
      readChatArtifactPublish('s1', row(60, { state: 'running', input: { action: 'publish' } }))
    ).toEqual({ kind: 'pending' })

    const found = [published, fromType, republished].flatMap((read) =>
      read?.kind === 'published' ? [read.artifact] : []
    )
    expect(newestDistinctChatArtifacts(found, 10)).toEqual([
      {
        url: 'https://claude.ai/artifact/QRuzCBpxRvsrtgQNVG6ekw',
        title: 'Slab blueprint v2',
        publishedAt: 30,
        sessionId: 's1'
      },
      {
        url: 'https://claude.ai/artifact/Doe5pNMcHUMBasKh17F7qR',
        title: 'Build plan',
        publishedAt: 20,
        sessionId: 's2'
      }
    ])
  })
})
