import { useCallback, useLayoutEffect, useRef, type ReactNode } from 'react'
import { PickerModal } from '../../components/sheets/PickerModal'
import type { HostProfile } from '../../host-catalog/host-profile'
import { useConnectedHostPicker } from '../../host-catalog/selection/use-connected-host-picker'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useOpenMobileTasks } from '../../tasks/use-open-mobile-tasks'

/**
 * The menu's Tasks: a computer's Tasks screen, straight away with one connected computer, else
 * after picking which. Absent (`open` undefined) until a computer is connected.
 */
export function useHomeTasksOpen(connectedHosts: HostProfile[]): {
  open: (() => void) | undefined
  picker: ReactNode
} {
  const t = useMobileTranslation()
  const openTasks = useOpenMobileTasks()
  const hostPicker = useConnectedHostPicker(connectedHosts)
  // Stable, so the menu's rows and Home's drawer-pick effect don't redraw on every render.
  const pickHost = useRef(hostPicker.pickHost)
  useLayoutEffect(() => {
    pickHost.current = hostPicker.pickHost
  })
  const open = useCallback(() => pickHost.current(openTasks), [openTasks])
  return {
    open: connectedHosts.length > 0 ? open : undefined,
    picker: (
      <PickerModal
        title={t('home.listFooter.openTasksOn', 'Open Tasks on')}
        {...hostPicker.pickerProps}
      />
    )
  }
}
