import * as z from 'zod'
import type { RpcClient } from '../../../transport/rpc/rpc-client-contract'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../../transport/rpc/rpc-operation-result-reader'
import { isMobileMethodUnavailableError } from '../../../transport/rpc/mobile-method-unavailable'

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

// The share link opens in the phone's browser, so only an HTTPS link on Orca's own sites is kept (the
// desktop's cloud fence): a computer can't list a lookalike page as an artifact.
function isOrcaShareLink(value: string): boolean {
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    return (
      url.protocol === 'https:' &&
      ['onorca.dev', 'orca.dev'].some((domain) => host === domain || host.endsWith(`.${domain}`))
    )
  } catch {
    return false
  }
}

export async function readMobileArtifacts(
  client: RpcClient,
  cursor?: string
): Promise<MobileArtifactsPage> {
  try {
    const response = await artifactsMobileList.request(client, cursor ? { cursor } : {})
    // An older computer refuses a method its phone allowlist lacks before it can say it has none.
    if (
      !response.ok &&
      isMobileMethodUnavailableError(response.error.code, response.error.message)
    ) {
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
        .filter((item) => isOrcaShareLink(item.shareUrl))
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
