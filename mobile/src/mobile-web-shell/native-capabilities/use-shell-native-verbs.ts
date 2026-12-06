import { useNativeDeviceVerbs } from '../../platform/use-native-device-verbs'
import { useNativeHostFileVerbs } from '../../platform/host-file-handoff/use-native-host-file-verbs'
import { useNativeImageActions } from '../../platform/image-actions/native-image-actions'
import { processDeviceStore } from '../../device-store/device-store'
import { serveDeviceStoreVerb } from './device-store-verb-server'
import { BRIDGE_STORE_VERB } from '../bridge/native-capabilities/bridge-store-verb'
import {
  storageReadParamsSchema,
  type BridgeNativeVerb
} from '../bridge/native-capabilities/bridge-native-verbs'

/** Serves each native verb a shell screen's page calls, on the device, for this host. */
export function useShellNativeVerbs(
  readySessionId: string | null,
  hostId: string,
  readWorkspaceKey: (key: string) => Promise<string | null>
): (verb: BridgeNativeVerb, params: unknown) => Promise<unknown> {
  // Create the media registry before the bridge; staged files belong to this page session.
  const serveDeviceVerb = useNativeDeviceVerbs(readySessionId, hostId)
  const serveHostFile = useNativeHostFileVerbs(hostId, readySessionId)
  const serveImageAction = useNativeImageActions(readySessionId)
  // Read the shell's storage for this host.
  return (verb, params) =>
    verb === 'native.storage.read'
      ? readWorkspaceKey(storageReadParamsSchema.parse(params).key).then((value) => ({ value }))
      : verb === 'native.pdf.view' || verb === 'native.file.share'
        ? serveHostFile(verb, params)
        : verb === 'native.image.act'
          ? serveImageAction(params)
          : verb === BRIDGE_STORE_VERB
            ? serveDeviceStoreVerb(processDeviceStore(), hostId, params)
            : serveDeviceVerb(verb, params)
}
