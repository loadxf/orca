import * as z from 'zod'
import type { RpcClient } from '../../../transport/rpc/rpc-client-contract'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../../transport/rpc/rpc-operation-result-reader'

const ArtifactItemSchema = z.looseObject({
  artifact: z.looseObject({
    slug: z.string().min(1),
    title: z.string().nullable(),
    originalFileName: z.string().nullable(),
    updatedAt: z.string()
  }),
  shareUrl: z.string()
})

// The desktop's ArtifactCloudOperation around one page of its list.
const ArtifactListReplySchema = z.union([
  z.looseObject({
    status: z.literal('ok'),
    value: z.looseObject({
      artifacts: z.array(ArtifactItemSchema),
      nextCursor: z.string().optional()
    })
  }),
  z.looseObject({ status: z.literal('reconnect-required') }),
  z.looseObject({ status: z.literal('unconfigured'), message: z.string() })
])

const artifactsMobileList = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'artifacts.mobile-list',
    method: 'artifacts.mobileList',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('artifacts-listed', ArtifactListReplySchema)
  })
)

export type MobileArtifact = Readonly<{
  slug: string
  title: string
  updatedAt: number
  shareUrl: string
}>

/** One computer's answer: a page of its artifacts, or why it lists none. */
export type MobileArtifactsPage =
  | { kind: 'listed'; artifacts: readonly MobileArtifact[]; nextCursor?: string }
  | { kind: 'signed-out' }
  | { kind: 'unconfigured'; message: string }
  | { kind: 'update-needed' }
  | { kind: 'failed'; message: string }

// The share link opens in the phone's browser, so only a web address is kept.
const isWebLink = (url: string): boolean => /^https:\/\//i.test(url)

export async function readMobileArtifacts(
  client: RpcClient,
  cursor?: string
): Promise<MobileArtifactsPage> {
  try {
    const response = await artifactsMobileList.request(client, cursor ? { cursor } : {})
    if (!response.ok && response.error.code === 'method_not_found') {
      return { kind: 'update-needed' }
    }
    const reply = artifactsMobileList.interpret(response)
    if (reply.status === 'reconnect-required') {
      return { kind: 'signed-out' }
    }
    if (reply.status === 'unconfigured') {
      return { kind: 'unconfigured', message: reply.message }
    }
    return {
      kind: 'listed',
      artifacts: reply.value.artifacts
        .filter((item) => isWebLink(item.shareUrl))
        .map((item) => ({
          slug: item.artifact.slug,
          title: item.artifact.title ?? item.artifact.originalFileName ?? item.artifact.slug,
          updatedAt: Date.parse(item.artifact.updatedAt) || 0,
          shareUrl: item.shareUrl
        })),
      ...(reply.value.nextCursor ? { nextCursor: reply.value.nextCursor } : {})
    }
  } catch (error) {
    return { kind: 'failed', message: error instanceof Error ? error.message : String(error) }
  }
}
