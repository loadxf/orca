// @vitest-environment happy-dom

import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BotSettingsView } from '@/components/bots/settings-view/BotSettingsView'
import { setBotSettingsPlace } from '@/components/bots/settings-view/bot-settings-place'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { publishBots } from '@/lib/bot-catalog-snapshot'
import { makeTestBot } from '../../../../shared/bots/bot.test-fixture'
import { selectLocalBotSettings } from './bot-settings-computer-ipc'

afterEach(() => {
  cleanup()
  setBotSettingsPlace('page', null)
  publishBots([])
  vi.unstubAllGlobals()
})

it('acknowledges the selected local bot only when the actual settings view renders it', async () => {
  const target = makeTestBot({ id: 'target', name: 'Selected bot' })
  const other = makeTestBot({ id: 'other', name: 'Other bot' })
  const replies: Record<string, unknown> = {
    'bots.list': { bots: [target, other], threadReplies: false },
    'bots.tools.list': { agent: target.agent, own: [], inherited: [] },
    'bots.tools.problems': { problems: {} },
    'bots.skillProjects.scan': { projects: [] }
  }
  vi.stubGlobal('api', {
    runtime: {
      call: async ({ method }: { method: string }) =>
        method in replies
          ? { ok: true, result: replies[method] }
          : { ok: false, error: { code: 'runtime_error', message: method } }
    }
  })
  publishBots([target, other])
  const select = {
    requestId: 'request',
    actor: { id: 'actor', name: 'Willy' },
    botId: target.id
  }
  const view = (bot: typeof target) => (
    <TooltipProvider>
      <ConfirmationDialogProvider>
        <BotSettingsView bot={bot} host="page" onExit={() => {}} onDeleted={() => {}} />
      </ConfirmationDialogProvider>
    </TooltipProvider>
  )
  const app = render(view(other))
  const reply = vi.fn()
  let cancel = () => {}
  try {
    act(() => {
      cancel = selectLocalBotSettings(select, reply)
    })
    expect(reply).not.toHaveBeenCalled()
    app.rerender(view(target))
    await waitFor(() =>
      expect(reply).toHaveBeenCalledExactlyOnceWith({
        requestId: 'request',
        selectedBotId: 'target'
      })
    )
    expect(
      within(screen.getByRole('navigation', { name: 'Bot settings' })).getByRole('button', {
        name: 'Selected bot'
      })
    ).toBeTruthy()
  } finally {
    cancel()
  }
})

it('refuses navigation while the person is editing or the target is missing', () => {
  const target = makeTestBot({ id: 'target' })
  publishBots([target])
  render(<input aria-label="Owner request draft" />)
  screen.getByRole('textbox', { name: 'Owner request draft' }).focus()
  const reply = vi.fn()
  const request = { requestId: 'editing', actor: { id: 'actor', name: 'Willy' }, botId: target.id }
  selectLocalBotSettings(request, reply)
  expect(reply).toHaveBeenCalledExactlyOnceWith({ requestId: 'editing', selectedBotId: null })
  screen.getByRole('textbox').blur()
  selectLocalBotSettings({ ...request, requestId: 'missing', botId: 'missing' }, reply)
  expect(reply).toHaveBeenLastCalledWith({ requestId: 'missing', selectedBotId: null })
})
