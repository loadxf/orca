// The bot's Settings list in the desktop's order: its name and picture, then Agent, Schedule, Items,
// Soul and memory, Access and Notifications, then Delete. Each group is one list; a page is one row here.
// The assistant's opens with what sets it apart and its own settings, as the desktop's does.
import { Fragment, type ReactNode } from 'react'
import { View } from 'react-native'
import { Bot as BotIcon } from 'lucide-react-native'
import { BOT_ITEM_DEFAULT_STALE_DAYS } from '../../../src/shared/bots/bot-items'
import {
  BOT_ITEMS_STALE_CHOICES,
  type BotItemsStale,
  type BotNotifications
} from '../../../src/shared/bot-types'
import { mobilePermissionModeCopy } from './mobile-permission-mode-copy'
import { botStartingPermission } from '../../../src/shared/bots/bot-access-reach'
import { ListRow } from '../components/list/ListGroup'
import {
  ChoiceRows,
  DrillRow,
  SwitchRow
} from '../host-screen/workspace-options/workspace-option-rows'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection as Section } from '../settings/settings-screen-frame'
import type { SheetBot } from './bot-sheet-operations'
import type { ConnectorPage } from './connectors/connector-pages'
import type { MobileBotAvatarSource } from './host-bot-row-facts'
import { botAgentLabel } from './mobile-bot-sheet-copy'
import { MobileBotAvatar } from './MobileBotAvatar'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'

/** The pages the list opens. */
export type SettingsRootPage =
  | 'identity'
  | 'agent'
  | 'permissions'
  | 'computer'
  | 'look-around'
  | 'tidy-up'
  | 'stale'
  | 'soul'
  | 'memory'
  | 'who-can-ask'
  | 'tools'
  | 'skills'
  | 'original'
  | 'reports-to'
  | 'projects'
  | 'memory-sharing'
  | 'agent-rules'
  | 'linked-skills'
  | 'plugins'

/** A row a feature adds to the list: the group it sits in, in the desktop's order within it. */
export type SettingsSlotRow = {
  key: string
  group:
    | 'identity'
    | 'schedule'
    | 'soul-and-memory'
    | 'access'
    | 'projects'
    | 'memory-sharing'
    | 'agents'
    | 'sharing'
    | 'notifications'
  node: ReactNode
}

/** What a feature adds to Settings: its rows, and the page that replaces the list while one is open. */
export type SettingsFeature = { rows: SettingsSlotRow[]; page: ReactNode }

/** A Settings page to open on from outside Settings: one the list opens, or one of Connectors' pages. */
export type BotSettingsTarget = SettingsRootPage | ConnectorPage

/** The mode new sessions start in, as the desktop shows it; an agent this phone doesn't know keeps its saved one. */
export function botPermissionSetting(bot: SheetBot) {
  const permission = botStartingPermission(bot, null)
  return { fixed: permission.fixed === true, mode: permission.mode ?? bot.permissionMode ?? null }
}

function staleLabel(t: ReturnType<typeof useMobileTranslation>, stale: BotItemsStale) {
  return stale === 'never'
    ? t('bots.settings.staleNever', 'Never')
    : t('bots.settings.staleDays', '{{days}} days', { days: stale })
}

/** Mark items stale after, as a pick-one page like How often. */
export function MobileBotStalePage(props: {
  stale: BotItemsStale | undefined
  disabled: boolean
  banner: ReactNode
  onBack: { label: string; onPress: () => void }
  onPick: (stale: BotItemsStale) => void
}) {
  const t = useMobileTranslation()
  return (
    <>
      <SheetHeader
        title={t('bots.settings.staleTitle', 'Mark items stale after')}
        onBack={props.onBack}
      />
      {props.banner}
      <ChoiceRows
        choices={BOT_ITEMS_STALE_CHOICES.map((choice) => ({
          id: String(choice),
          label: staleLabel(t, choice)
        }))}
        selected={String(props.stale ?? BOT_ITEM_DEFAULT_STALE_DAYS)}
        disabled={props.disabled}
        onSelect={(id) => {
          const picked = BOT_ITEMS_STALE_CHOICES.find((choice) => String(choice) === id)
          if (picked !== undefined) {
            props.onPick(picked)
          }
        }}
      />
      <SettingsNote>
        {t(
          'bots.settings.staleDetail',
          'No activity for this long. Planned items get 3 times as long.'
        )}
      </SettingsNote>
    </>
  )
}

export function MobileBotSettingsRoot(props: {
  bot: SheetBot
  avatar: MobileBotAvatarSource
  hostName: string
  online: boolean
  /** A save is in flight, or the host is offline: switches wait. */
  locked: boolean
  open: (page: SettingsRootPage) => void
  setActive: (active: boolean) => void
  setNotification: (key: keyof BotNotifications, on: boolean) => void
  onDelete: () => void
  isAssistant?: boolean
  /** Above the list, under the page's header. */
  header: ReactNode
  /** The features' rows, each in its group. */
  rows: SettingsSlotRow[]
}) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const { bot } = props
  const agent = botAgentLabel(bot.agent)
  const state = bot.paused
    ? t('bots.settings.paused', 'Paused')
    : t('bots.settings.active', 'Active')
  const permission = botPermissionSetting(bot)
  const permissionCopy = permission.mode
    ? mobilePermissionModeCopy(bot.agent, permission.mode, t)
    : null
  const rowsIn = (group: SettingsSlotRow['group']) =>
    props.rows
      .filter((row) => row.group === group)
      .map((row) => <Fragment key={row.key}>{row.node}</Fragment>)
  const schedule = rowsIn('schedule')
  const sharing = rowsIn('sharing')
  const projects = rowsIn('projects')
  const memorySharing = rowsIn('memory-sharing')
  const agents = rowsIn('agents')
  const notification = (key: keyof BotNotifications, label: string, detail: string) => (
    <SwitchRow
      label={label}
      detail={detail}
      value={bot.notifications[key]}
      disabled={props.locked}
      onChange={(on) => props.setNotification(key, on)}
    />
  )
  return (
    <>
      {props.header}
      {/* Offline, as on the desktop: everything dims; rows still open their pages to read. */}
      <View style={!props.online && styles.offline}>
        {props.isAssistant ? <MobileAssistantSettingsIntro /> : null}
        <Section first={!props.isAssistant}>
          <ListRow
            leading={<MobileBotAvatar avatar={props.avatar} size={40} />}
            title={bot.name}
            strong
            subtitle={[agent, state, props.hostName].join(' · ')}
            subtitleLines={1}
            navigates
            onPress={() => props.open('identity')}
            accessibilityLabel={t(
              'bots.settings.editIdentity',
              'Edit {{name}}’s name and picture',
              {
                name: bot.name
              }
            )}
          />
          {rowsIn('identity')}
        </Section>
        <Section title={t('bots.settings.agent', 'Agent')}>
          <DrillRow
            label={t('bots.settings.agentAndModel', 'Agent and model')}
            value={`${agent} · ${bot.launch?.model ?? t('bots.settings.chatDefault', 'your chat default')}`}
            detail
            onPress={() => props.open('agent')}
          />
          {/* An agent that asks no approvals only ever runs with full access, so there is nothing to pick. */}
          {permission.fixed ? (
            <ListRow
              title={t('bots.settings.permissions', 'Permissions')}
              subtitle={permissionCopy?.description}
              value={permissionCopy?.label}
            />
          ) : (
            <DrillRow
              label={t('bots.settings.permissions', 'Permissions')}
              value={permissionCopy?.label ?? t('bots.settings.sameAsChats', 'Same as chats')}
              onPress={() => props.open('permissions')}
            />
          )}
          <DrillRow
            label={t('bots.settings.computer', 'Computer')}
            value={props.hostName}
            onPress={() => props.open('computer')}
          />
          <SwitchRow
            label={t('bots.settings.active', 'Active')}
            detail={t('bots.settings.activeDetail', 'Answers messages and runs automations.')}
            value={!bot.paused}
            disabled={props.locked}
            onChange={props.setActive}
          />
        </Section>
        {schedule.length > 0 ? (
          <Section title={t('bots.settings.schedule', 'Schedule')}>{schedule}</Section>
        ) : null}
        <Section title={t('bots.settings.items', 'Items')}>
          <DrillRow
            label={t('bots.settings.staleTitle', 'Mark items stale after')}
            value={staleLabel(t, bot.itemsStale ?? BOT_ITEM_DEFAULT_STALE_DAYS)}
            onPress={() => props.open('stale')}
          />
        </Section>
        <Section title={t('bots.settings.soulAndMemory', 'Soul and memory')}>
          {rowsIn('soul-and-memory')}
        </Section>
        <Section title={t('bots.settings.access', 'Access')}>{rowsIn('access')}</Section>
        {/* The owner's own settings after Access, as on the desktop; a bot cannot change them. */}
        {projects.length > 0 ? (
          <Section title={t('bots.forkSettings.projects', 'Projects')}>{projects}</Section>
        ) : null}
        {memorySharing.length > 0 ? (
          <Section title={t('bots.forkSettings.memorySharing', 'Memory sharing')}>
            {memorySharing}
          </Section>
        ) : null}
        {agents.length > 0 ? (
          <Section
            title={t('bots.forkSettings.agentsTitle', 'Agents it starts')}
            footer={t(
              'bots.forkSettings.agentsFoot',
              'Only you can change these; a bot cannot. Agents in a terminal get the rules once, when they start.'
            )}
          >
            {agents}
          </Section>
        ) : null}
        {/* Its own group after Access, as on the desktop. */}
        {sharing.length > 0 ? <Section>{sharing}</Section> : null}
        <Section title={t('bots.settings.notifications', 'Notifications')}>
          {rowsIn('notifications')}
          {notification(
            'needsPermission',
            t('bots.settings.needsPermission', 'Needs permission'),
            t('bots.settings.needsPermissionDetail', 'When it or a worker needs your approval.')
          )}
          {notification(
            'taskComplete',
            t('bots.settings.taskComplete', 'Task complete'),
            t('bots.settings.taskCompleteDetail', 'A thread, automation or worker finishes.')
          )}
          {notification(
            'couldNotFinish',
            t('bots.settings.couldNotFinish', 'Couldn’t finish'),
            t('bots.settings.couldNotFinishDetail', 'An automation run or worker fails.')
          )}
        </Section>
        {props.isAssistant ? null : (
          <Section>
            <ListRow
              title={t('bots.settings.deleteBot', 'Delete bot…')}
              destructive
              disabled={props.locked}
              onPress={props.onDelete}
              accessibilityRole="button"
            />
          </Section>
        )}
      </View>
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  offline: { opacity: 0.6 }
}))

/** The top of the assistant's settings: what sets it apart from other bots, then its own settings,
 *  which only the Orca window on the computer changes. */
function MobileAssistantSettingsIntro() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  return (
    <>
      <Section
        first
        footer={t(
          'fork.assistant.reachNote2',
          'This is your assistant. It has tools. Messages from other people go to chats of its own that have none, and it asks you before it sends, shares, deletes, spends or changes another bot, unless you switch on Always allow below.'
        )}
      >
        <ListRow
          leading={<BotIcon size={20} color={colors.textPrimary} />}
          title={t('fork.assistant.settings.title', 'Personal assistant')}
          strong
          subtitle={t(
            'fork.assistant.settings.about',
            'Your permanent personal assistant, set apart from your other bots: it can’t be deleted, it reads every bot’s chats and memory, and it reviews your chats each night to learn.'
          )}
          subtitleLines={6}
        />
      </Section>
      <Section
        title={t('fork.assistant.settings.ownTitle', 'Assistant settings')}
        footer={t(
          'fork.assistant.settings.onComputer',
          'Change these in the Orca window on your computer.'
        )}
      >
        <ListRow
          title={t('fork.assistant.always.title', 'Always allow')}
          subtitle={t(
            'fork.assistant.settings.alwaysDetail',
            'What it may do without asking you first.'
          )}
          subtitleLines={2}
        />
        <ListRow
          title={t('fork.assistant.check.title', 'What powers it')}
          subtitle={t(
            'fork.assistant.settings.checkDetail',
            'Its provider, and what its chats with no tools run on.'
          )}
          subtitleLines={2}
        />
        <ListRow
          title={t('fork.assistant.limits.title', 'Quiet hours and limits')}
          subtitle={t(
            'fork.assistant.settings.limitsDetail',
            'When it stays quiet, how much it says unasked, and its daily caps.'
          )}
          subtitleLines={2}
        />
        <ListRow
          title={t('fork.assistant.routines.title', 'Routines')}
          subtitle={t(
            'fork.assistant.settings.routinesDetail',
            'Morning brief, end-of-day summary, inbox triage and meeting prep.'
          )}
          subtitleLines={2}
        />
      </Section>
    </>
  )
}
