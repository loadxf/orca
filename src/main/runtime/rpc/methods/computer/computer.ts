import {
  callComputerSidecarAction,
  callComputerSidecarCapabilities,
  callComputerSidecarLaunchApp,
  callComputerSidecarListApps,
  callComputerSidecarListWindows,
  callComputerSidecarSnapshot
} from '../../../../computer/sidecar-transport/sidecar-client'
import { assertTeamAllowsComputerUse } from '../../../../computer/computer-team-policy'
import { guardOrcaWindow } from '../../../../fork-computer/orca-window-guard'
import { defineMethod } from '../../core'
import { forkCallerOf } from '../../../../fork-bots/fork-caller'
import { willyAuthority } from '../../../../fork-assistant/willy-owner-authority'
import { getRuntimeDesktopSurface } from '../../../construction/runtime-desktop-surface'
import { withDesktopAutomation } from '../../../local-enrollment-interaction'
import { ORCA_BOT_SETTINGS_METHODS } from './orca-bot-settings-control'
import {
  Click,
  ComputerObserveTarget,
  ComputerPermissions,
  Drag,
  Hotkey,
  LaunchApp,
  ListApps,
  ListWindows,
  PasteText,
  PerformSecondaryAction,
  PressKey,
  Scroll,
  SetValue,
  TypeText
} from '../../../../../shared/rpc-contract/computer/computer-schemas-params'
import {
  ComputerCapabilitiesParams,
  ComputerPermissionsStatusParams
} from '../../../../../shared/rpc-contract/computer/computer-params'

// Decision 40: none of these drives an Orca window.
const sidecar = guardOrcaWindow({
  launchApp: (params) => withDesktopAutomation(() => callComputerSidecarLaunchApp(params)),
  listWindows: (params) => withDesktopAutomation(() => callComputerSidecarListWindows(params)),
  snapshot: (params) => withDesktopAutomation(() => callComputerSidecarSnapshot(params)),
  action: (method, params) => withDesktopAutomation(() => callComputerSidecarAction(method, params))
})

export const COMPUTER_METHODS = [
  ...ORCA_BOT_SETTINGS_METHODS,
  defineMethod({
    name: 'computer.openOrcaBotSettings',
    permission: 'desktop-control',
    params: null,
    handler: (_params, context) => {
      const caller = forkCallerOf(context)
      const proof = willyAuthority(caller, 'computer.openOrcaBotSettings')
      if (caller.kind !== 'bot' || !proof || proof.grantId !== null) {
        throw new Error('assistant_authority_required: use Willy’s verified local request.')
      }
      assertTeamAllowsComputerUse()
      const desktop = getRuntimeDesktopSurface()
      const windowId = desktop.trustedWindowId?.()
      if (
        windowId == null ||
        !desktop.sendToWindow(windowId, 'ui:openSettings', {
          kind: 'verified-assistant',
          botId: caller.botId
        })
      ) {
        throw new Error('runtime_unavailable: no Orca window can receive the settings request.')
      }
      return { requested: true as const }
    }
  }),
  defineMethod({
    name: 'computer.capabilities',
    permission: 'workspace',
    params: ComputerCapabilitiesParams,
    handler: async () => {
      return await callComputerSidecarCapabilities()
    }
  }),
  defineMethod({
    name: 'computer.listApps',
    permission: 'desktop-control',
    params: ListApps,
    handler: async () => {
      return await callComputerSidecarListApps()
    }
  }),
  defineMethod({
    name: 'computer.permissions',
    permission: 'desktop-control',
    params: ComputerPermissions,
    handler: async (params) => {
      assertTeamAllowsComputerUse()
      const { openComputerUsePermissions } =
        await import('../../../../computer/macos-permissions/macos-computer-use-permissions')
      return openComputerUsePermissions(params.id, { skipGranted: params.skipGranted === true })
    }
  }),
  defineMethod({
    name: 'computer.permissionsStatus',
    permission: 'workspace',
    params: ComputerPermissionsStatusParams,
    handler: async () => {
      const { computerUsePermissionStatusGate } =
        await import('../../../../computer/macos-permissions/macos-computer-use-permission-status-gate')
      return computerUsePermissionStatusGate.read()
    }
  }),
  defineMethod({
    name: 'computer.launchApp',
    permission: 'desktop-control',
    params: LaunchApp,
    handler: async (params) => {
      return await sidecar.launchApp(params)
    }
  }),
  defineMethod({
    name: 'computer.listWindows',
    permission: 'desktop-control',
    params: ListWindows,
    handler: async (params) => {
      return await sidecar.listWindows(params)
    }
  }),
  defineMethod({
    name: 'computer.getAppState',
    permission: 'desktop-control',
    params: ComputerObserveTarget,
    handler: async (params) => {
      return await sidecar.snapshot(params)
    }
  }),
  defineMethod({
    name: 'computer.click',
    permission: 'desktop-control',
    params: Click,
    handler: async (params) => {
      return await sidecar.action('click', params)
    }
  }),
  defineMethod({
    name: 'computer.performSecondaryAction',
    permission: 'desktop-control',
    params: PerformSecondaryAction,
    handler: async (params) => {
      return await sidecar.action('performSecondaryAction', params)
    }
  }),
  defineMethod({
    name: 'computer.scroll',
    permission: 'desktop-control',
    params: Scroll,
    handler: async (params) => {
      return await sidecar.action('scroll', params)
    }
  }),
  defineMethod({
    name: 'computer.drag',
    permission: 'desktop-control',
    params: Drag,
    handler: async (params) => {
      return await sidecar.action('drag', params)
    }
  }),
  defineMethod({
    name: 'computer.typeText',
    permission: 'desktop-control',
    params: TypeText,
    handler: async (params) => {
      return await sidecar.action('typeText', params)
    }
  }),
  defineMethod({
    name: 'computer.pressKey',
    permission: 'desktop-control',
    params: PressKey,
    handler: async (params) => {
      return await sidecar.action('pressKey', params)
    }
  }),
  defineMethod({
    name: 'computer.hotkey',
    permission: 'desktop-control',
    params: Hotkey,
    handler: async (params) => {
      return await sidecar.action('hotkey', params)
    }
  }),
  defineMethod({
    name: 'computer.pasteText',
    permission: 'desktop-control',
    params: PasteText,
    handler: async (params) => {
      return await sidecar.action('pasteText', params)
    }
  }),
  defineMethod({
    name: 'computer.setValue',
    permission: 'desktop-control',
    params: SetValue,
    handler: async (params) => {
      return await sidecar.action('setValue', params)
    }
  })
]
