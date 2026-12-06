import * as z from 'zod'
import { lazyZodSchema } from '../../../../../src/shared/schema/lazy-zod-schema'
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
  z.looseObject({ status: z.literal('unconfigured'), message: z.string() }),
  // The cloud list failed on the computer, which still sends its chat-published pages.
  z.looseObject({ status: z.literal('failed'), message: z.string() })
])

// A page a chat on the computer published with Claude's Artifact tool; malformed entries drop alone.
const ChatArtifactSchema = lazyZodSchema(() =>
  z.object({
    url: z.string(),
    title: z.string().min(1),
    publishedAt: z.number(),
    chat: z
      .object({
        sessionId: z.string().min(1),
        name: z.string().nullable(),
        workspaceId: z.string().min(1),
        executionHostId: z.string().min(1)
      })
      .nullable()
  })
)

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

export type MobileChatArtifact = Readonly<{
  url: string
  title: string
  publishedAt: number
  /** The chat that published it, while the computer still has it. */
  chat: Readonly<{
    sessionId: string
    name: string | null
    workspaceId: string
    executionHostId: string
  }> | null
}>

/** One computer's answer: a page of its Orca Cloud artifacts, or why it lists none, beside the
 *  pages its chats published (first page only; an older computer sends none). */
export type MobileArtifactsPage = (
  | { kind: 'listed'; artifacts: readonly MobileArtifact[]; nextCursor?: string }
  | { kind: 'signed-out' }
  | { kind: 'unconfigured'; message: string }
  | { kind: 'update-needed' }
  | { kind: 'failed'; message: string }
) & { chatArtifacts: readonly MobileChatArtifact[] }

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

// Claude's own artifact pages: https on claude.ai, an artifact path, nothing else.
function isClaudeArtifactLink(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      url.hostname.toLowerCase() === 'claude.ai' &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      /^\/(?:code\/)?artifact\/[A-Za-z0-9-]+$/.test(url.pathname)
    )
  } catch {
    return false
  }
}

function readChatArtifacts(value: unknown): MobileChatArtifact[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.flatMap((entry) => {
    const parsed = ChatArtifactSchema.safeParse(entry)
    return parsed.success &&
      (isClaudeArtifactLink(parsed.data.url) || isOrcaShareLink(parsed.data.url))
      ? [parsed.data]
      : []
  })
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
      return { kind: 'update-needed', chatArtifacts: [] }
    }
    const reply = artifactsMobileList.interpret(response)
    const chatArtifacts = readChatArtifacts(reply.chatArtifacts)
    if (reply.status === 'reconnect-required') {
      return { kind: 'signed-out', chatArtifacts }
    }
    if (reply.status === 'unconfigured') {
      return { kind: 'unconfigured', message: reply.message, chatArtifacts }
    }
    if (reply.status === 'failed') {
      return { kind: 'failed', message: reply.message, chatArtifacts }
    }
    return {
      kind: 'listed',
      chatArtifacts,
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
    return {
      kind: 'failed',
      message: error instanceof Error ? error.message : String(error),
      chatArtifacts: []
    }
  }
}
