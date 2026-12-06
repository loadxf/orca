// Settings › a computer › Bots, as the desktop's Settings › Bots: the computer's Bots switch, then each
// of its bots, which opens that bot's own Settings (agent, schedule, memory, connectors, skills…).
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import { ListRow } from '../../components/list/ListGroup'
import { SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { MobileBotAvatar } from '../../bots/MobileBotAvatar'
import { mobileBotAvatarSource } from '../../bots/host-bot-row-facts'
import type { HostBotsRead } from '../../bots/host-bots-read'
import { botAgentLabel } from '../../bots/mobile-bot-sheet-copy'
import { useOpenBotHome } from '../../bots/use-open-bot-home'
import { mobileSessionBotSettingsTarget } from '../../session/mobile-session-item-target'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { SettingsEmptyRow, SettingsSection } from '../settings-screen-frame'
import { computerBotsEnabledWrite } from './computer-settings-operations'

export function ComputerBotsSection(props: {
  hostId: string
  client: RpcClient | null
  online: boolean
  bots: HostBotsRead | null
  refresh: () => void
  showToast: (message: string) => void
}) {
  const t = useMobileTranslation()
  const router = useRouter()
  const openBotHome = useOpenBotHome({ standalone: true })
  const [saving, setSaving] = useState(false)
  // Only the latest tap opens, and none after this page has gone.
  const latestTap = useRef(0)
  useEffect(
    () => () => {
      latestTap.current = -1
    },
    []
  )
  const openBotSettings = (bot: Parameters<typeof openBotHome>[1]) => {
    const tap = latestTap.current + 1
    latestTap.current = tap
    openBotHome({ pairedHostId: props.hostId, executionHost: LOCAL_EXECUTION_HOST_ID }, bot, {
      botItem: mobileSessionBotSettingsTarget(),
      current: () => latestTap.current === tap
    })
  }
  const { bots, client } = props
  if (bots?.kind === 'no-capability') {
    return (
      <SettingsSection title={t('settings.computer.bots', 'Bots')}>
        <SettingsEmptyRow>
          {t(
            'settings.computer.botsUpdate',
            'Update Orca on this computer to change its bots from the phone.'
          )}
        </SettingsEmptyRow>
      </SettingsSection>
    )
  }
  const listed = bots?.kind === 'bots' ? bots : null
  const setEnabled = async (on: boolean) => {
    if (!client) {
      return
    }
    setSaving(true)
    try {
      computerBotsEnabledWrite.interpret(
        await computerBotsEnabledWrite.request(
          client,
          { botsEnabled: on },
          { failWhenDisconnected: true }
        )
      )
    } catch (error) {
      props.showToast(
        error instanceof Error && error.message
          ? error.message
          : t('settings.computer.saveFailed', 'Couldn’t save. Try again.')
      )
    } finally {
      setSaving(false)
      props.refresh()
    }
  }
  return (
    <SettingsSection
      title={t('settings.computer.bots', 'Bots')}
      footer={
        listed?.enabled
          ? t(
              'settings.computer.botsFooter',
              'Each bot’s settings: its agent, schedule, soul and memory, connectors, tools, skills, memory sharing and plugins.'
            )
          : t(
              'settings.computer.enableBotsDetail',
              'Shows this computer’s bots and lets them take messages and run automations. Turning this off hides them; their folders, memory and chats stay where they are.'
            )
      }
    >
      <SwitchRow
        label={t('settings.computer.enableBots', 'Enable bots')}
        value={listed?.enabled ?? false}
        disabled={!listed || !props.online || saving}
        onChange={(on) => void setEnabled(on)}
      />
      {listed?.enabled
        ? listed.bots.map((bot) => (
            <ListRow
              key={bot.id}
              leading={<MobileBotAvatar avatar={mobileBotAvatarSource(bot)} size={28} />}
              title={bot.name}
              subtitle={
                bot.paused
                  ? `${botAgentLabel(bot.agent)} · ${t('bots.settings.paused', 'Paused')}`
                  : botAgentLabel(bot.agent)
              }
              navigates
              disabled={!props.online}
              onPress={() => openBotSettings(bot)}
            />
          ))
        : null}
      {listed?.enabled ? (
        <ListRow
          title={t('settings.computer.botProjects', 'Projects')}
          subtitle={t(
            'settings.computer.botProjectsDetail',
            'Default computer, and each project’s bots, leader, instructions and shared memory'
          )}
          subtitleLines={2}
          navigates
          disabled={!props.online}
          onPress={() =>
            router.push({ pathname: '/computer-projects', params: { hostId: props.hostId } })
          }
        />
      ) : null}
    </SettingsSection>
  )
}
