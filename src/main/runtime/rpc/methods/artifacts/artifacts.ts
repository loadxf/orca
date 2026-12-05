import { defineMethod } from '../../core'
import {
  ArtifactsDeleteParams,
  ListOptions,
  MobileListOptions,
  SourceRequest,
  WriteRequest
} from '../../../../../shared/rpc-contract/artifacts/artifacts-params'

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
      const page = await runtime.listArtifacts(params.cursor ? { cursor: params.cursor } : {})
      if (page.status !== 'ok') {
        return page
      }
      // Only what the phone lists leaves this computer, whatever else the cloud's reply carries.
      return {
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
