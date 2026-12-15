import { defineMethod, InvalidArgumentError, type RpcContext } from '../../core'
import {
  ArtifactsDeleteParams,
  ListOptions,
  MobileListOptions,
  SourceRequest,
  WriteRequest
} from '../../../../../shared/rpc-contract/artifacts/artifacts-params'
import type { ChatArtifactListing } from '../../../../artifacts/chat-artifacts/chat-published-artifact-index'
import type { ArtifactWriteFence } from '../../../../artifacts/artifact-cloud-auth-context'
import type { ArtifactAccountTarget } from '../../../../../shared/rpc-contract/artifacts/artifacts-params'
import { willyArtifactArgs } from '../../../../fork-assistant/willy-artifact-action'
import { willyEffectGuard } from '../../../../fork-assistant/willy-owner-authority'
import { forkCallerOf } from '../../../../fork-bots/fork-caller'

function artifactWriteFence(
  method: string,
  params: { expectedAccount?: ArtifactAccountTarget; expectedSlug?: string },
  context: RpcContext
): ArtifactWriteFence | undefined {
  if (!params.expectedAccount && params.expectedSlug === undefined) {
    return undefined
  }
  const args = willyArtifactArgs(method, params)
  if (!args) {
    throw new InvalidArgumentError(
      'Name an exact artifact and Orca Cloud account without connection overrides.'
    )
  }
  return {
    account: args.expectedAccount,
    expectedSlug: 'expectedSlug' in args ? args.expectedSlug : undefined,
    beforeWrite: willyEffectGuard(forkCallerOf(context), method, args)
  }
}

async function readChatArtifactsForPhone(): Promise<ChatArtifactListing[]> {
  try {
    const { listChatPublishedArtifacts } =
      await import('../../../../artifacts/chat-artifacts/chat-published-artifact-index')
    return await listChatPublishedArtifacts()
  } catch (error) {
    console.warn('[artifacts] Could not read chat-published artifacts:', error)
    return []
  }
}

export const ARTIFACT_METHODS = [
  defineMethod({
    name: 'artifacts.list',
    permission: 'workspace',
    params: ListOptions,
    handler: (params, { runtime }) => runtime.listArtifacts(params)
  }),
  defineMethod({
    name: 'artifacts.mobileList',
    permission: 'workspace',
    params: MobileListOptions,
    handler: async (params, { runtime }) => {
      // Chat-published pages ride on the first page only, and a cloud failure must not hide them.
      const [cloud, chat] = await Promise.allSettled([
        runtime.listArtifacts(params.cursor ? { cursor: params.cursor } : {}),
        params.cursor ? Promise.resolve([]) : readChatArtifactsForPhone()
      ])
      const chatArtifacts = chat.status === 'fulfilled' ? chat.value : []
      if (cloud.status === 'rejected') {
        console.warn('[artifacts] Could not list Orca Cloud artifacts for a phone:', cloud.reason)
        return {
          status: 'failed',
          message: 'Orca Cloud artifacts could not be listed.',
          chatArtifacts
        }
      }
      const page = cloud.value
      if (page.status !== 'ok') {
        return { ...page, chatArtifacts }
      }
      // Only what the phone lists leaves this computer, whatever else the cloud's reply carries.
      return {
        chatArtifacts,
        status: page.status,
        value: {
          artifacts: page.value.artifacts.map(({ artifact, shareUrl }) => ({
            artifact: {
              slug: artifact.slug,
              title: artifact.title,
              originalFileName: artifact.originalFileName,
              updatedAt: artifact.updatedAt
            },
            shareUrl
          })),
          ...(page.value.nextCursor ? { nextCursor: page.value.nextCursor } : {})
        }
      }
    }
  }),
  defineMethod({
    name: 'artifacts.getPublishedLink',
    permission: 'workspace',
    params: SourceRequest,
    handler: (params, { runtime }) => runtime.getPublishedArtifactLink(params)
  }),
  defineMethod({
    name: 'artifacts.share',
    permission: 'workspace',
    params: WriteRequest,
    handler: (params, context) => {
      const fence = artifactWriteFence('artifacts.share', params, context)
      return fence
        ? context.runtime.shareArtifact(params, fence)
        : context.runtime.shareArtifact(params)
    }
  }),
  defineMethod({
    name: 'artifacts.publish',
    permission: 'workspace',
    params: WriteRequest,
    handler: (params, context) => {
      const fence = artifactWriteFence('artifacts.publish', params, context)
      return fence
        ? context.runtime.publishArtifact(params, fence)
        : context.runtime.publishArtifact(params)
    }
  }),
  defineMethod({
    name: 'artifacts.update',
    permission: 'workspace',
    params: WriteRequest,
    handler: (params, { runtime }) => runtime.updateArtifact(params)
  }),
  defineMethod({
    name: 'artifacts.unshare',
    permission: 'workspace',
    params: SourceRequest,
    handler: (params, context) => {
      const fence = artifactWriteFence('artifacts.unshare', params, context)
      return fence
        ? context.runtime.unshareArtifact(params, fence)
        : context.runtime.unshareArtifact(params)
    }
  }),
  defineMethod({
    name: 'artifacts.delete',
    permission: 'workspace',
    params: ArtifactsDeleteParams,
    handler: (params, context) => {
      const fence = artifactWriteFence('artifacts.delete', params, context)
      return fence
        ? context.runtime.deleteArtifact(params.id, params, fence)
        : context.runtime.deleteArtifact(params.id, params)
    }
  })
]
