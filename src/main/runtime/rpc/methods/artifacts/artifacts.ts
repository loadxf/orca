import { defineMethod } from '../../core'
import {
  ArtifactsDeleteParams,
  ListOptions,
  MobileListOptions,
  SourceRequest,
  WriteRequest
} from '../../../../../shared/rpc-contract/artifacts/artifacts-params'
import type { ChatArtifactListing } from '../../../../artifacts/chat-artifacts/chat-published-artifact-index'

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
    handler: (params, { runtime }) => runtime.shareArtifact(params)
  }),
  defineMethod({
    name: 'artifacts.publish',
    permission: 'workspace',
    params: WriteRequest,
    handler: (params, { runtime }) => runtime.publishArtifact(params)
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
    handler: (params, { runtime }) => runtime.unshareArtifact(params)
  }),
  defineMethod({
    name: 'artifacts.delete',
    permission: 'workspace',
    params: ArtifactsDeleteParams,
    handler: (params, { runtime }) => runtime.deleteArtifact(params.id, params)
  })
]
