import { describe, expect, it, vi } from 'vitest'
import type {
  ComputerActionResult,
  ComputerLaunchAppResult,
  ComputerListWindowsResult,
  ComputerSnapshotResult
} from '../../shared/computer/computer-use-runtime-types'
import { RuntimeClientError } from '../computer/runtime-client-error'
import { guardOrcaWindow } from './orca-window-guard'

function createGuardedHarness() {
  const launchApp = vi.fn(async (): Promise<ComputerLaunchAppResult> => ({
    app: { name: 'Safari', bundleId: 'com.apple.Safari', pid: 4242 },
    launched: true,
    delivery: 'background'
  }))
  const listWindows = vi.fn(async (): Promise<ComputerListWindowsResult> => ({
    app: { name: 'Safari', bundleId: 'com.apple.Safari', pid: 4242 },
    windows: []
  }))
  const snapshot = vi.fn(async (): Promise<ComputerSnapshotResult> => ({
    snapshot: {
      id: 'snap-1',
      app: { name: 'Safari', bundleId: 'com.apple.Safari', pid: 4242 },
      window: { title: 'Home', width: 800, height: 600 },
      coordinateSpace: 'window',
      treeText: '',
      elementCount: 0,
      focusedElementId: null
    },
    screenshot: null,
    screenshotStatus: { state: 'skipped', reason: 'no_screenshot_flag' }
  }))
  const action = vi.fn(async (): Promise<ComputerActionResult> => ({
    snapshot: {
      id: 'snap-2',
      app: { name: 'Safari', bundleId: 'com.apple.Safari', pid: 4242 },
      window: { title: 'Home', width: 800, height: 600 },
      coordinateSpace: 'window',
      treeText: '',
      elementCount: 0,
      focusedElementId: null
    },
    screenshot: null,
    screenshotStatus: { state: 'skipped', reason: 'no_screenshot_flag' }
  }))
  return {
    guarded: guardOrcaWindow({ launchApp, listWindows, snapshot, action }),
    launchApp,
    listWindows,
    snapshot,
    action
  }
}

describe('guardOrcaWindow', () => {
  it.each([
    'Orca',
    ' Orca ',
    '\tOrca\n',
    'com.stablyai.orca',
    ' com.stablyai.orca ',
    ' com.stablyai.orca.dev ',
    'Orca.exe',
    '  Orca.EXE  ',
    'Orca.app',
    '/Applications/Orca.app',
    '/Applications/Orca.app/',
    '~/Applications/Orca.app',
    '/Applications/Orca.app/Contents/MacOS/Orca',
    '/Applications/Orca.app/Contents/MacOS/Electron',
    'C:\\Users\\alice\\AppData\\Local\\Programs\\orca\\Orca.exe',
    'C:/Program Files/Orca/Orca.exe',
    'orca-ide',
    '/usr/bin/orca-ide',
    'orca-ide.exe'
  ])('blocks launchApp for Orca specifier %s before invoking sidecar', async (app) => {
    const { guarded, launchApp } = createGuardedHarness()

    await expect(guarded.launchApp({ app, activate: true })).rejects.toThrowError(
      RuntimeClientError
    )
    await expect(guarded.launchApp({ app, activate: true })).rejects.toMatchObject({
      code: 'app_blocked'
    })
    expect(launchApp).not.toHaveBeenCalled()
  })

  it('refuses launchApp if an alias resolves to an Orca app', async () => {
    const { guarded, launchApp } = createGuardedHarness()
    launchApp.mockResolvedValueOnce({
      app: { name: 'Orca', bundleId: 'com.stablyai.orca', pid: 9999 },
      launched: false,
      delivery: 'background'
    })

    await expect(guarded.launchApp({ app: 'custom-alias' })).rejects.toMatchObject({
      code: 'app_blocked'
    })
  })

  it.each([
    'Safari',
    '/Applications/Safari.app',
    'C:\\Windows\\System32\\notepad.exe',
    'OrcaSlicer',
    '/Applications/OrcaSlicer.app',
    'C:\\Program Files\\OrcaSlicer\\orca-slicer.exe',
    'C:\\Users\\alice\\orca\\MyTool.exe',
    'com.example.orca',
    'com.stablyai.orca-unrelated'
  ])('allows launchApp for unrelated app specifier %s', async (app) => {
    const { guarded, launchApp } = createGuardedHarness()

    const result = await guarded.launchApp({ app })
    expect(result.app.name).toBe('Safari')
    expect(launchApp).toHaveBeenCalledWith({ app })
  })

  it('keeps blocking listWindows, snapshot, and action when resolved app is Orca', async () => {
    const { guarded, listWindows, snapshot, action } = createGuardedHarness()
    listWindows.mockResolvedValue({
      app: { name: 'Orca', bundleId: 'com.stablyai.orca', pid: 9999 },
      windows: []
    })

    await expect(guarded.listWindows({ app: 'alias' })).rejects.toMatchObject({
      code: 'app_blocked'
    })
    await expect(guarded.snapshot({ app: 'alias' })).rejects.toMatchObject({
      code: 'app_blocked'
    })
    await expect(guarded.action('click', { app: 'alias' })).rejects.toMatchObject({
      code: 'app_blocked'
    })
    expect(snapshot).not.toHaveBeenCalled()
    expect(action).not.toHaveBeenCalled()
  })
})
