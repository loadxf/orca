import { Bot, ChevronLeft, Cpu, FolderGit2 } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native'
import Animated, {
  withTiming,
  type EntryAnimationsValues,
  type ExitAnimationsValues
} from 'react-native-reanimated'
import { mobileBotAvatarSource } from '../../bots/host-bot-row-facts'
import { MobileBotAvatar } from '../../bots/MobileBotAvatar'
import { botAgentLabel } from '../../bots/mobile-bot-sheet-copy'
import { bottomDrawerStylesSheet } from '../../components/bottom-drawer/bottom-drawer-styles'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { ListGroup, ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { concentricRadius, pressedStyle, radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { HOME_EASE_OUT } from '../home-motion'
import type { NewChatState } from './use-new-chat'

const RISE_MS = 240
const FALL_MS = 180

// The card rises from the bar and sinks back into it; written out as the native bundle has no presets.
function riseIn(values: EntryAnimationsValues) {
  'worklet'
  return {
    initialValues: { opacity: 0, transform: [{ translateY: values.targetHeight / 4 }] },
    animations: {
      opacity: withTiming(1, { duration: RISE_MS, easing: HOME_EASE_OUT }),
      transform: [{ translateY: withTiming(0, { duration: RISE_MS, easing: HOME_EASE_OUT }) }]
    }
  }
}

function sinkOut(values: ExitAnimationsValues) {
  'worklet'
  return {
    initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
    animations: {
      opacity: withTiming(0, { duration: FALL_MS }),
      transform: [{ translateY: withTiming(values.currentHeight / 4, { duration: FALL_MS }) }]
    }
  }
}

function fadeIn() {
  'worklet'
  return { initialValues: { opacity: 0 }, animations: { opacity: withTiming(1) } }
}

function fadeOut() {
  'worklet'
  return { initialValues: { opacity: 1 }, animations: { opacity: withTiming(0) } }
}

/**
 * New chat's choices, as the Claude app's composer menu draws them: each row says what is picked and
 * opens its list. The menu's New chat button below becomes Start in the same place, so with the
 * assistant picked already, a second tap there starts its chat.
 */
export function MobileNewChatPanel(props: {
  chat: NewChatState
  /** More than one computer is paired, so each bot says which it runs on. */
  nameComputers: boolean
  /** Absent while no computer is connected to start a workspace on. */
  onNewProject?: () => void
  /** Room under the card where no bar is below it (its buttons are in a side status column). */
  bottomInset?: number
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const drawer = useThemedStyles(bottomDrawerStylesSheet)
  const reduceMotion = useReduceMotion()
  const [list, setList] = useState<'bot' | 'agent' | null>(null)
  const { chat } = props
  const picked = chat.picked
  const iconColor = colors.textSecondary

  const main = (
    <>
      <ListGroup separatorInset={spacing.lg} style={styles.group}>
        <ListRow
          title={t('home.newChat.bot', 'Bot')}
          leading={<Bot size={18} color={iconColor} />}
          value={picked ? picked.bot.name : t('home.newChat.noBot', 'None reachable')}
          valueIcon={
            picked ? (
              <MobileBotAvatar avatar={mobileBotAvatarSource(picked.bot)} size={16} />
            ) : undefined
          }
          navigates={chat.bots.length > 1}
          disabled={chat.bots.length === 0}
          onPress={chat.bots.length > 1 ? () => setList('bot') : undefined}
        />
        <ListRow
          title={t('home.newChat.agent', 'Agent')}
          leading={<Cpu size={18} color={iconColor} />}
          value={chat.agent ? botAgentLabel(chat.agent) : undefined}
          valueIcon={chat.agent ? <MobileAgentIcon agentId={chat.agent} size={14} /> : undefined}
          navigates={chat.agents.length > 1}
          disabled={!picked}
          onPress={chat.agents.length > 1 ? () => setList('agent') : undefined}
        />
      </ListGroup>
      {props.onNewProject ? (
        <ListGroup style={[styles.group, styles.secondGroup]}>
          <ListRow
            // An action, not a value: it leaves these choices for New workspace.
            title={t('home.newChat.inProject', 'New workspace in a project')}
            leading={<FolderGit2 size={18} color={colors.accentBlue} />}
            accent
            navigates
            onPress={props.onNewProject}
          />
        </ListGroup>
      ) : null}
      {chat.bots.length === 0 ? (
        <Text style={styles.note}>
          {t('home.newChat.noBots', 'No bot is on a connected computer right now.')}
        </Text>
      ) : null}
    </>
  )

  const back = (title: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.back', 'Back')}
      onPress={() => setList(null)}
      hitSlop={8}
      style={({ pressed }) => [styles.back, pressed && pressedStyle]}
    >
      <ChevronLeft size={20} color={colors.textPrimary} />
      <Text style={styles.backTitle} accessibilityRole="header">
        {title}
      </Text>
    </Pressable>
  )

  const botList = (
    <>
      {back(t('home.newChat.bot', 'Bot'))}
      <ListGroup separatorInset={spacing.lg} style={styles.group}>
        {chat.bots.map((row) => (
          <ListRow
            key={row.key}
            title={row.bot.name}
            emphasis="content"
            subtitle={
              row.assistant
                ? t('home.newChat.assistant', 'Your assistant')
                : props.nameComputers
                  ? row.hostLabel
                  : undefined
            }
            subtitleLines={1}
            leading={<MobileBotAvatar avatar={mobileBotAvatarSource(row.bot)} size={22} />}
            selected={picked?.key === row.key}
            accessibilityRole="radio"
            onPress={() => {
              chat.pickBot(row)
              setList(null)
            }}
          />
        ))}
      </ListGroup>
    </>
  )

  const agentList = (
    <>
      {back(t('home.newChat.agent', 'Agent'))}
      <ListGroup separatorInset={spacing.lg} style={styles.group}>
        {chat.agents.map((agent, index) => (
          <ListRow
            key={agent}
            title={botAgentLabel(agent)}
            subtitle={
              index === 0 ? t('home.newChat.botDefault', 'What this bot runs on') : undefined
            }
            subtitleLines={1}
            leading={<MobileAgentIcon agentId={agent} size={18} />}
            selected={chat.agent === agent}
            accessibilityRole="radio"
            onPress={() => {
              chat.pickAgent(agent)
              setList(null)
            }}
          />
        ))}
      </ListGroup>
    </>
  )

  return (
    <>
      {/* The menu's pane starts at the top, so this dims under the status bar too, as a sheet's does. */}
      <Animated.View style={drawer.backdrop} entering={fadeIn} exiting={fadeOut}>
        <Pressable
          style={drawer.backdropPressable}
          accessibilityRole="button"
          accessibilityLabel={t('common.close', 'Close')}
          onPress={chat.hide}
        />
      </Animated.View>
      <Animated.View
        style={[styles.card, { bottom: spacing.md + (props.bottomInset ?? 0) }]}
        entering={reduceMotion ? fadeIn : riseIn}
        exiting={reduceMotion ? fadeOut : sinkOut}
        accessibilityViewIsModal
      >
        <ScrollView
          contentContainerStyle={styles.content}
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          {list === 'bot' ? botList : list === 'agent' ? agentList : main}
        </ScrollView>
      </Animated.View>
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  card: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    maxHeight: '70%',
    borderRadius: radii.floating,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.floatingCardBorder,
    backgroundColor: colors.sheetSurface,
    overflow: 'hidden'
  },
  content: { padding: spacing.md },
  // Groups follow the card's curve at the card's padding.
  group: { borderRadius: concentricRadius(radii.floating, spacing.md) },
  secondGroup: { marginTop: spacing.md },
  note: {
    ...type.footnote,
    color: colors.textSecondary,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.md
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    marginBottom: spacing.xs
  },
  backTitle: { ...type.navTitle, color: colors.textPrimary }
}))
