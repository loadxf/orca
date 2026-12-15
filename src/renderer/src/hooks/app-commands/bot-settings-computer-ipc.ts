import { toast } from 'sonner'
import { openBotSettingsPage } from '@/components/bots/bot-settings-open'
import { readBotSettingsPlace } from '@/components/bots/settings-view/bot-settings-place'
import { readBots } from '@/lib/bot-catalog'
import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type {
  OrcaBotSettingsSelection,
  OrcaBotSettingsSelectionReply
} from '../../../../shared/computer/orca-bot-settings-control'

export function selectLocalBotSettings(
  { requestId, botId, actor }: OrcaBotSettingsSelection,
  reply: (result: OrcaBotSettingsSelectionReply) => void
): () => void {
  const store = useAppStore.getState()
  const editing = document.activeElement?.closest('input, textarea, [contenteditable="true"]')
  if (
    editing ||
    store.activeModal !== 'none' ||
    hasVisibleOverlay() ||
    document.querySelector('[role="dialog"][aria-modal="true"]') ||
    (store.activeView === 'settings' && readBotSettingsPlace('page')?.page) ||
    store.settings?.activeRuntimeEnvironmentId ||
    !readBots().some((bot) => bot.id === botId && bot.hostId === 'local')
  ) {
    reply({ requestId, selectedBotId: null })
    return () => {}
  }

  function finish(selectedBotId: string | null): void {
    cancel()
    reply({ requestId, selectedBotId })
    if (selectedBotId) {
      toast.info(
        translate('settings.bots.agentOpened', '{{name}} opened this bot’s settings', {
          name: actor.name
        })
      )
    }
  }
  const check = () => {
    const current = useAppStore.getState()
    if (
      current.activeView !== 'settings' ||
      readBotSettingsPlace('page')?.botId !== botId ||
      current.settings?.activeRuntimeEnvironmentId
    ) {
      finish(null)
      return
    }
    const section = document.querySelectorAll<HTMLElement>('[data-orca-local-bot-settings]')
    if (
      [...section].some(
        (node) =>
          node.dataset.orcaLocalBotSettings === botId &&
          !node.closest('[hidden], [aria-hidden="true"]')
      )
    ) {
      finish(botId)
    }
  }
  const observer = new MutationObserver(check)
  const timer = window.setTimeout(() => finish(null), 4_000)
  const cancel = () => {
    observer.disconnect()
    window.clearTimeout(timer)
  }
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden', 'aria-hidden']
  })
  openBotSettingsPage(botId)
  check()
  return cancel
}

export function registerBotSettingsComputerIpc(unsubs: (() => void)[]): void {
  const { onSelectBotSettingsForAgent, replySelectBotSettingsForAgent } = window.api.ui
  if (!onSelectBotSettingsForAgent || !replySelectBotSettingsForAgent) {
    return
  }
  let cancel: (() => void) | undefined
  unsubs.push(
    onSelectBotSettingsForAgent((request) => {
      cancel?.()
      cancel = selectLocalBotSettings(request, replySelectBotSettingsForAgent)
    })
  )
  unsubs.push(() => cancel?.())
}
