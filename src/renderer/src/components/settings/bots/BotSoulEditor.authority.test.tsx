// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BotSoulEditor } from './BotSoulEditor'

vi.mock('@/i18n/use-translate', () => ({
  useTranslate: () => (_key: string, fallback: string) => fallback
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('keeps a disk draft inactive through editor focus changes and a synthetic approval click', async () => {
  const saveSoul = vi.fn()
  vi.stubGlobal('api', {
    forkBots: {
      saveSoul,
      readSoul: async () => ({
        approved: { text: 'Approved instructions', revision: 'review-1' },
        disk: { text: 'Different disk draft', signature: 'synthetic-disk' },
        storeAvailable: true
      }),
      onChanged: () => () => {}
    }
  })
  render(
    <BotSoulEditor
      home={{
        bot: { id: 'fixture', hostId: 'local', folderWorkspaceId: 'home' },
        folderPath: '/fixture/home'
      }}
    />
  )
  const active = await screen.findByRole('region', { name: 'Approved SOUL' })
  expect(active.textContent).toContain('Approved instructions')
  expect(active.textContent).not.toContain('Different disk draft')
  fireEvent.click(screen.getByRole('button', { name: 'Review disk version' }))
  const field = screen.getByRole('textbox', { name: 'Final SOUL to approve' })
  expect(field instanceof HTMLTextAreaElement && field.value).toBe('Different disk draft')
  fireEvent.blur(field)
  fireEvent.click(screen.getByRole('button', { name: 'Approve and save SOUL' }))
  expect(saveSoul).not.toHaveBeenCalled()
})
