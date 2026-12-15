import type { SignOutCurrentOrcaProfileResult } from '../../../shared/orca-profiles/orca-profiles'
import { ensureActiveOrcaProfile } from '../profile-index-store'
import { getOrcaCloudAuthConfig, isOrcaCloudDevAuthEnabled } from './profile-cloud-auth-config'
import {
  invalidateCloudSessionChanges,
  readCloudSession,
  signOutCloudSession
} from '../cloud-session/profile-cloud-session-owner'
import { revokeOrcaCloudSession } from './profile-cloud-client'
import { unlinkOrcaProfileFromCloud } from './profile-cloud-index'
import { getOrcaProfileAuthStatusFromProfile } from './profile-cloud-auth-status'
import { endOrcaCloudSignInProgress } from './profile-cloud-sign-in-progress'
import { clearRelayRegionPreferenceCache } from '../../runtime/mobile-cloud-relay/region-selection/relay-region-preference'
import {
  assertWillyBusinessEffectCurrent,
  currentWillyBusinessEffect
} from '../../fork-assistant/willy-effect-context'
import * as connectAttempts from './profile-cloud-connect-attempts'

export async function signOutCurrentOrcaProfile(
  userDataPath: string
): Promise<SignOutCurrentOrcaProfileResult> {
  assertWillyBusinessEffectCurrent()
  // Pending browser sign-ins must not relink after explicit sign-out.
  const signOutEpoch = connectAttempts.supersedeCloudConnectAttempts()
  endOrcaCloudSignInProgress()
  const active = ensureActiveOrcaProfile(userDataPath)
  const configState = getOrcaCloudAuthConfig()
  const session = readCloudSession(active.profile.id, userDataPath)
  // Fence before network I/O so in-flight refreshes cannot save after sign-out.
  invalidateCloudSessionChanges(active.profile.id, userDataPath)
  if (!isOrcaCloudDevAuthEnabled() && configState.configured && session.status === 'found') {
    await revokeOrcaCloudSession(configState.config, session.session).catch(() => {
      console.warn('[profiles] Cloud session revocation could not be confirmed during sign-out.')
    })
  }
  if (connectAttempts.cloudConnectLinkEpoch() > signOutEpoch) {
    const current = ensureActiveOrcaProfile(userDataPath)
    return {
      status: 'signed-out',
      auth: getOrcaProfileAuthStatusFromProfile(
        ensureActiveOrcaProfile(userDataPath),
        userDataPath
      ),
      activeProfileId: current.index.activeProfileId,
      profiles: current.index.profiles
    }
  }
  assertWillyBusinessEffectCurrent()
  if (
    currentWillyBusinessEffect() &&
    ensureActiveOrcaProfile(userDataPath).profile.id !== active.profile.id
  ) {
    throw new Error('The active profile changed before sign-out completed.')
  }
  signOutCloudSession(active.profile.id, userDataPath)
  const list = unlinkOrcaProfileFromCloud(active.profile.id, userDataPath)
  try {
    clearRelayRegionPreferenceCache(userDataPath)
  } catch {
    console.warn('[profiles] Could not clear the relay region cache after sign-out.')
  }
  return {
    status: 'signed-out',
    auth: getOrcaProfileAuthStatusFromProfile(ensureActiveOrcaProfile(userDataPath), userDataPath),
    activeProfileId: list.activeProfileId,
    profiles: list.profiles
  }
}
