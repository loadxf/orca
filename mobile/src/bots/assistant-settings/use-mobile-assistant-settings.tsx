// The assistant's own settings in its Settings, as the window's: Always allow, What powers it, Quiet
// hours and limits, and Routines, each a page that writes on its computer. Only a phone marked as
// yours may; the computer refuses any other, and the rows then say why.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DrillRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { ListRow } from '../../components/list/ListGroup'
import { mobileForkActionErrorText } from '../../fork-bots/mobile-fork-chat-actions'
import { hostReadClient } from '../../query/host-read-client'
import { forkBotsSettingsRead } from '../fork-settings/fork-bot-settings-operations'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useSettingsHostRead } from '../../settings/use-settings-host-read'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { botAgentLabel } from '../mobile-bot-sheet-copy'
import type { SettingsFeature, SettingsRootPage } from '../MobileBotSettingsRoot'
import {
  readAssistantSettings,
  runAssistantProviderCheck,
  sendAssistantSetting,
  type AssistantSettingChange,
  type PhoneAssistantSettings
} from './assistant-settings-operations'
import { MobileAssistantAlwaysAllowPage } from './MobileAssistantAlwaysAllowPage'
import { MobileAssistantPowersPage } from './MobileAssistantPowersPage'
import { MobileAssistantLimitsPage } from './MobileAssistantLimitsPage'
import { MobileAssistantRoutinesPage } from './MobileAssistantRoutinesPage'
import { alwaysAllowOnCount, routinesOnCount } from './assistant-settings-copy'

/** Saves one change; answers whether the computer took it. */
export type AssistantSettingSave = (change: AssistantSettingChange) => Promise<boolean>

/** What every assistant settings page gets. */
export type AssistantSettingsPageProps = {
  client: RpcClient | null
  settings: PhoneAssistantSettings
  save: AssistantSettingSave
  /** Offline or saving: switches and fields wait. */
  locked: boolean
  banner: ReactNode
  onBack: { label: string; onPress: () => void }
  showToast: (message: string, durationMs?: number) => void
  /** The provider check, held here so leaving the page neither loses its result nor its run. */
  providerCheck: { running: boolean; run: () => void }
}

export function useMobileAssistantSettings(
  settings: {
    client: RpcClient | null
    routeBot: { bot: { id: string }; reads: number }
    showToast: (message: string, durationMs?: number) => void
    hostName: string
    online: boolean
  },
  options: {
    banner: ReactNode
    locked: boolean
    page: SettingsRootPage | null
    setPage: (page: SettingsRootPage | null) => void
  }
): SettingsFeature & { isAssistant: boolean } {
  const t = useMobileTranslation()
  const { client, showToast, online } = settings
  const { reads } = settings.routeBot
  // Asked again on each reconnect and route read, so a reconnect or a new assistant shows here.
  const [assistantBotId, setAssistantBotId] = useState<string | null>(null)
  useEffect(() => {
    if (!client || !online) {
      return
    }
    let live = true
    // Only the computer's answer replaces what is known; a failed read keeps it.
    void forkBotsSettingsRead
      .request(hostReadClient(client))
      .then((reply) => forkBotsSettingsRead.interpret(reply).assistantBotId)
      .then(
        (id) => live && setAssistantBotId(id),
        () => {}
      )
    return () => {
      live = false
    }
  }, [client, online, reads])
  const isAssistant = assistantBotId === settings.routeBot.bot.id
  const read = useSettingsHostRead(isAssistant ? client : null, readAssistantSettings, reads)
  // What the computer answered the last save with, tied to the read it followed: a newer read wins.
  const [kept, setKeptOver] = useState<{
    over: typeof read.value
    settings: PhoneAssistantSettings
  } | null>(null)
  const latestRead = useRef(read.value)
  useEffect(() => {
    latestRead.current = read.value
  })
  const setKept = (
    next: (current: PhoneAssistantSettings | null) => PhoneAssistantSettings
  ): void =>
    setKeptOver((held) => ({
      over: latestRead.current,
      settings: next(held && held.over === latestRead.current ? held.settings : null)
    }))
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false)
  if (!isAssistant) {
    return { rows: [], page: null, isAssistant }
  }
  const value =
    (kept && kept.over === read.value ? kept.settings : null) ??
    (read.value === 'unavailable' ? null : read.value)

  const save: AssistantSettingSave = async (change) => {
    if (!client) {
      return false
    }
    setSaving(true)
    try {
      const saved = await sendAssistantSetting(client, change)
      setKept(() => saved)
      return true
    } catch (error) {
      showToast(
        mobileForkActionErrorText(
          error,
          t('bots.forkSettings.saveFailed', 'Couldn’t save. Try again.'),
          t
        ),
        2400
      )
      return false
    } finally {
      setSaving(false)
    }
  }

  const runCheck = async (base: PhoneAssistantSettings) => {
    if (!client || checking) {
      return
    }
    setChecking(true)
    const failed = t('fork.assistant.settings.checkFailed', 'The check didn’t finish. Try again.')
    try {
      const providerCheck = await runAssistantProviderCheck(client)
      if (providerCheck) {
        setKept((current) => ({ ...(current ?? base), providerCheck }))
      } else {
        showToast(failed, 2400)
      }
    } catch (error) {
      showToast(mobileForkActionErrorText(error, failed, t), 2400)
    } finally {
      setChecking(false)
    }
  }

  if (!value) {
    const why =
      read.value === 'unavailable'
        ? t(
            'fork.assistant.settings.updateHost',
            'Update Orca on {{host}} to change these from the phone.',
            { host: settings.hostName }
          )
        : read.error !== null
          ? mobileForkActionErrorText(
              new Error(read.error),
              t('bots.settings.readFailed', 'Couldn’t load'),
              t
            )
          : null
    return {
      rows: why
        ? [
            {
              key: 'assistant-unavailable',
              group: 'assistant',
              node: (
                <ListRow
                  title={t('fork.assistant.settings.unavailableTitle', 'Can’t change these here')}
                  subtitle={why}
                  subtitleLines={4}
                  {...(read.value === 'unavailable'
                    ? {}
                    : {
                        value: t('bots.homeFile.retry', 'Retry'),
                        onPress: read.retry
                      })}
                />
              )
            }
          ]
        : [],
      page: null,
      isAssistant
    }
  }

  const pageProps: AssistantSettingsPageProps = {
    client,
    settings: value,
    save,
    locked: options.locked || saving,
    banner: options.banner,
    onBack: {
      label: t('bots.lookAround.back', 'Back to Settings'),
      onPress: () => options.setPage(null)
    },
    showToast,
    providerCheck: { running: checking, run: () => void runCheck(value) }
  }
  const onCount = (count: number) =>
    count > 0
      ? t('fork.assistant.settings.onCount', '{{count}} on', { count })
      : t('bots.forkSettings.off', 'Off')
  const row = (key: SettingsRootPage, label: string, summary: string) => ({
    key,
    group: 'assistant' as const,
    node: <DrillRow label={label} value={summary} detail onPress={() => options.setPage(key)} />
  })
  const { limits } = value
  return {
    isAssistant,
    rows: [
      row(
        'assistant-always',
        t('fork.assistant.always.title', 'Always allow'),
        onCount(alwaysAllowOnCount(value.alwaysAllow))
      ),
      row(
        'assistant-powers',
        t('fork.assistant.check.title', 'What powers it'),
        value.toolFreeAgent
          ? t('fork.assistant.settings.toolFreeOn', 'Chats with no tools on {{agent}}', {
              agent: botAgentLabel(value.toolFreeAgent)
            })
          : t('fork.assistant.check.ownAgent', 'Its own agent')
      ),
      row(
        'assistant-limits',
        t('fork.assistant.limits.title', 'Quiet hours and limits'),
        t(
          'fork.assistant.settings.limitsLine',
          'Quiet {{from}}:00–{{until}}:00 · {{messages}} messages a day',
          {
            from: limits.quietFrom,
            until: limits.quietUntil,
            messages: limits.messagesPerDay
          }
        )
      ),
      row(
        'assistant-routines',
        t('fork.assistant.routines.title', 'Routines'),
        onCount(routinesOnCount(value.routines) + (value.followUps ? 1 : 0))
      )
    ],
    page:
      options.page === 'assistant-always' ? (
        <MobileAssistantAlwaysAllowPage {...pageProps} />
      ) : options.page === 'assistant-powers' ? (
        <MobileAssistantPowersPage {...pageProps} />
      ) : options.page === 'assistant-limits' ? (
        <MobileAssistantLimitsPage {...pageProps} />
      ) : options.page === 'assistant-routines' ? (
        <MobileAssistantRoutinesPage {...pageProps} />
      ) : null
  }
}
