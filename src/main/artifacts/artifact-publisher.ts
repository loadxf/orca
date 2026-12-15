import type {
  ArtifactListItem,
  ArtifactPublishResult,
  ArtifactWriteRequest
} from '../../shared/artifacts/artifacts'
import { OrcaCloudRequestError } from '../orca-profiles/cloud-auth/profile-cloud-client'
import {
  artifactRequest,
  artifactWriteBodiesMatch,
  artifactWriteBody
} from './artifact-cloud-request'
import { artifactOperationQueueKey, type ArtifactAuthContext } from './artifact-cloud-auth-context'
import {
  type ArtifactCreateIntent,
  getArtifactCreateIntent,
  getOrCreateArtifactCreateIntent,
  removeArtifactCreateIntent
} from './artifact-create-intent-store'
import {
  getArtifactShareRecord,
  refreshArtifactShareRecordExpiration,
  removeArtifactShareRecords,
  saveArtifactShareRecord
} from './artifact-share-record-store'

type ArtifactCreateResponse = ArtifactListItem & { editToken: string }

type ArtifactCreateOutcome = {
  editToken: string
  intent: ArtifactCreateIntent
  result: ArtifactPublishResult
}

function discardsCreateIntent(error: unknown): boolean {
  return (
    error instanceof OrcaCloudRequestError &&
    error.statusCode >= 400 &&
    error.statusCode < 500 &&
    ![408, 409, 425, 429].includes(error.statusCode)
  )
}

export class ArtifactPublisher {
  private readonly queues = new Map<string, Promise<void>>()

  constructor(private readonly userDataPath: string) {}

  async share(
    request: ArtifactWriteRequest,
    token: string,
    apiUrl: string,
    auth: ArtifactAuthContext,
    idempotencyKey: string
  ): Promise<ArtifactListItem> {
    return this.runForSource(request.sourceKey, auth, async () => {
      auth.assertCurrent()
      const pending = await getArtifactCreateIntent(
        auth.profileId,
        this.userDataPath,
        request.sourceKey,
        auth.scope
      )
      if (
        auth.exactWrite &&
        !pending &&
        (await getArtifactShareRecord(
          auth.profileId,
          this.userDataPath,
          request.sourceKey,
          auth.scope
        ))
      ) {
        throw new Error('This source already has a published artifact. Its link was not changed.')
      }
      const created = await this.create(request, token, apiUrl, auth, idempotencyKey, pending)
      if (pending && !artifactWriteBodiesMatch(pending.body, artifactWriteBody(request))) {
        const item = await this.updateExisting(request, token, apiUrl, auth, {
          slug: created.result.item.artifact.slug,
          editToken: created.editToken
        })
        await this.removeCreateIntent(request, auth, created.intent)
        return item
      }
      await this.removeCreateIntent(request, auth, created.intent)
      return created.result.item
    })
  }

  publish(
    request: ArtifactWriteRequest,
    token: string,
    apiUrl: string,
    auth: ArtifactAuthContext,
    idempotencyKey: string
  ): Promise<ArtifactPublishResult> {
    if (auth.exactWrite) {
      return this.share(request, token, apiUrl, auth, idempotencyKey).then((item) => ({
        change: 'created',
        item
      }))
    }
    return this.runForSource(request.sourceKey, auth, async () => {
      auth.assertCurrent()
      const pending = await getArtifactCreateIntent(
        auth.profileId,
        this.userDataPath,
        request.sourceKey,
        auth.scope
      )
      if (pending) {
        const created = await this.create(request, token, apiUrl, auth, idempotencyKey, pending)
        if (artifactWriteBodiesMatch(pending.body, artifactWriteBody(request))) {
          await this.removeCreateIntent(request, auth, created.intent)
          return created.result
        }
        const item = await this.updateExisting(request, token, apiUrl, auth, {
          slug: created.result.item.artifact.slug,
          editToken: created.editToken
        })
        await this.removeCreateIntent(request, auth, created.intent)
        return { change: 'created', item }
      }
      const record = await getArtifactShareRecord(
        auth.profileId,
        this.userDataPath,
        request.sourceKey,
        auth.scope
      )
      if (record) {
        try {
          const item = await this.updateExisting(request, token, apiUrl, auth, record)
          return { change: 'updated', item }
        } catch (error) {
          if (!(error instanceof OrcaCloudRequestError) || error.statusCode !== 404) {
            throw error
          }
          await removeArtifactShareRecords(
            auth.profileId,
            this.userDataPath,
            auth.scope,
            { sourceKey: request.sourceKey, slug: record.slug },
            auth.assertCurrent
          )
        }
      }
      const created = await this.create(request, token, apiUrl, auth, idempotencyKey, null)
      await this.removeCreateIntent(request, auth, created.intent)
      return created.result
    })
  }

  runForSource<T>(
    sourceKey: string,
    auth: Pick<ArtifactAuthContext, 'profileId' | 'scope'>,
    operation: () => Promise<T>
  ): Promise<T> {
    return this.runSerialized(artifactOperationQueueKey('source', auth, sourceKey), operation)
  }

  runForSlug<T>(
    slug: string,
    auth: Pick<ArtifactAuthContext, 'profileId' | 'scope'>,
    operation: () => Promise<T>
  ): Promise<T> {
    return this.runSerialized(artifactOperationQueueKey('slug', auth, slug), operation)
  }

  private updateExisting(
    request: ArtifactWriteRequest,
    token: string,
    apiUrl: string,
    auth: ArtifactAuthContext,
    record: { slug: string; editToken: string }
  ): Promise<ArtifactListItem> {
    return this.runForSlug(record.slug, auth, async () => {
      auth.assertCanSend()
      const item = await artifactRequest<ArtifactListItem>(apiUrl, token, `/${record.slug}`, {
        method: 'PUT',
        editToken: record.editToken,
        body: artifactWriteBody(request),
        rateLimitReplay: auth.rateLimitReplay
      })
      await refreshArtifactShareRecordExpiration(
        auth.profileId,
        this.userDataPath,
        request.sourceKey,
        auth.scope,
        record,
        item.artifact.expiresAt,
        auth.assertCurrent
      )
      return item
    })
  }

  private async create(
    request: ArtifactWriteRequest,
    token: string,
    apiUrl: string,
    auth: ArtifactAuthContext,
    idempotencyKey: string,
    pending: ArtifactCreateIntent | null
  ): Promise<ArtifactCreateOutcome> {
    if (
      auth.exactWrite &&
      pending &&
      !artifactWriteBodiesMatch(pending.body, artifactWriteBody(request))
    ) {
      throw new Error('A different artifact for this source is already pending.')
    }
    const replaying = pending !== null
    const intent =
      pending ??
      (await getOrCreateArtifactCreateIntent(
        auth.profileId,
        this.userDataPath,
        request.sourceKey,
        auth.scope,
        idempotencyKey,
        artifactWriteBody(request),
        auth.assertCanSend
      ))
    if (replaying || auth.exactWrite) {
      // A replay skips the guarded intent write, so it checks the sign-out fence here.
      auth.assertCanSend()
    }
    let response: ArtifactCreateResponse
    try {
      response = await artifactRequest<ArtifactCreateResponse>(apiUrl, token, '', {
        method: 'POST',
        body: intent.body,
        idempotencyKey: intent.idempotencyKey,
        rateLimitReplay: auth.rateLimitReplay
      })
    } catch (error) {
      // A replay may outlive its server receipt, so never abandon a possibly committed artifact.
      if (!replaying && discardsCreateIntent(error)) {
        await removeArtifactCreateIntent(
          auth.profileId,
          this.userDataPath,
          request.sourceKey,
          auth.scope,
          intent.idempotencyKey
        )
      }
      throw error
    }
    await saveArtifactShareRecord(
      auth.profileId,
      this.userDataPath,
      request.sourceKey,
      {
        slug: response.artifact.slug,
        editToken: response.editToken,
        shareUrl: response.shareUrl,
        expiresAt: response.artifact.expiresAt,
        ...auth.scope
      },
      auth.assertCurrent
    )
    return {
      editToken: response.editToken,
      intent,
      result: {
        change: 'created',
        item: { artifact: response.artifact, shareUrl: response.shareUrl }
      }
    }
  }

  private removeCreateIntent(
    request: ArtifactWriteRequest,
    auth: ArtifactAuthContext,
    intent: ArtifactCreateIntent
  ): Promise<void> {
    return removeArtifactCreateIntent(
      auth.profileId,
      this.userDataPath,
      request.sourceKey,
      auth.scope,
      intent.idempotencyKey
    )
  }

  private async runSerialized<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(key) ?? Promise.resolve()
    let release = (): void => {}
    const released = new Promise<void>((resolve) => {
      release = resolve
    })
    const ready = previous.catch(() => {})
    const current = ready.then(() => released)
    this.queues.set(key, current)
    await ready
    try {
      return await operation()
    } finally {
      release()
      if (this.queues.get(key) === current) {
        this.queues.delete(key)
      }
    }
  }
}
