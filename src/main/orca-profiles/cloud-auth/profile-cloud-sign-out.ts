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
  userDataPath: string,
  profileId?: string
): Promise<SignOutCurrentOrcaProfileResult> {
  assertWillyBusinessEffectCurrent()
  const active = ensureActiveOrcaProfile(userDataPath)
  if (profileId !== undefined && active.profile.id !== profileId) {
    throw new Error('The selected Orca profile is no longer active.')
  }
  // Pending browser sign-ins must not relink after explicit sign-out.
  const signOutEpoch = connectAttempts.supersedeCloudConnectAttempts()
  endOrcaCloudSignInProgress()
  const configState = getOrcaCloudAuthConfig()
  const session = readCloudSession(active.profile.id, userDataPath)
  // Fence before network I/O so in-flight refreshes cannot save after sign-out.
  invalidateCloudSessionChanges(active.profile.id, userDataPath)
  if (!isOrcaCloudDevAuthEnabled() && configState.configured && session.status === 'found') {
    await revokeOrcaCloudSession(configState.config, session.session).catch(() => {
      console.warn('[profiles] Cloud session revocation could not be confirmed during sign-out.')
    })
  }
  const current = ensureActiveOrcaProfile(userDataPath)
  if (connectAttempts.cloudConnectLinkEpoch() > signOutEpoch) {
    return {
      status: 'signed-out',
      auth: getOrcaProfileAuthStatusFromProfile(current, userDataPath),
      activeProfileId: current.index.activeProfileId,
      profiles: current.index.profiles
    }
  }
  assertWillyBusinessEffectCurrent()
  if (
    (currentWillyBusinessEffect() || profileId !== undefined) &&
    current.profile.id !== active.profile.id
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
  const profile = list.profiles.find(({ id }) => id === list.activeProfileId) ?? current.profile
  return {
    status: 'signed-out',
    auth: getOrcaProfileAuthStatusFromProfile({ ...current, profile }, userDataPath),
    activeProfileId: list.activeProfileId,
    profiles: list.profiles
  }
}
