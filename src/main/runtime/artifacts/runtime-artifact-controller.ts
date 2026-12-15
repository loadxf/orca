import type {
  ArtifactCloudOperation,
  ArtifactCloudOptions,
  ArtifactListItem,
  ArtifactListOptions,
  ArtifactListPage,
  ArtifactPublishedLink,
  ArtifactPublishResult,
  ArtifactWriteRequest
} from '../../../shared/artifacts/artifacts'
import { SharingUnavailableOnHostError } from '../../../shared/remote-runtime/host-status/sharing-unavailable-on-host'
import type { ArtifactCloudService } from '../../artifacts/artifact-cloud-service'
import type { ArtifactWriteFence } from '../../artifacts/artifact-cloud-auth-context'

export class RuntimeArtifactController {
  private service: ArtifactCloudService | null = null

  setService(service: ArtifactCloudService): void {
    this.service = service
  }

  hasService(): boolean {
    return this.service !== null
  }

  list(options: ArtifactListOptions): Promise<ArtifactCloudOperation<ArtifactListPage>> {
    return this.requireService().list(options)
  }

  getPublishedLink(
    request: ArtifactCloudOptions & { sourceKey: string }
  ): Promise<ArtifactCloudOperation<ArtifactPublishedLink | null>> {
    return this.requireService().getPublishedLink(request)
  }

  share(
    request: ArtifactWriteRequest,
    fence?: ArtifactWriteFence
  ): Promise<ArtifactCloudOperation<ArtifactListItem>> {
    return this.requireService().share(request, fence)
  }

  publish(
    request: ArtifactWriteRequest,
    fence?: ArtifactWriteFence
  ): Promise<ArtifactCloudOperation<ArtifactPublishResult>> {
    return this.requireService().publish(request, fence)
  }

  update(request: ArtifactWriteRequest): Promise<ArtifactCloudOperation<ArtifactListItem>> {
    return this.requireService().update(request)
  }

  unshare(
    request: ArtifactCloudOptions & { sourceKey: string },
    fence?: ArtifactWriteFence
  ): Promise<ArtifactCloudOperation<void>> {
    return this.requireService().unshare(request, fence)
  }

  delete(
    id: string,
    options: ArtifactCloudOptions,
    fence?: ArtifactWriteFence
  ): Promise<ArtifactCloudOperation<void>> {
    return this.requireService().delete(id, options, fence)
  }

  private requireService(): ArtifactCloudService {
    if (!this.service) {
      throw new SharingUnavailableOnHostError()
    }
    return this.service
  }
}
