import { FolderGit2 } from 'lucide-react-native'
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
import { ListGroup, ListRow, SectionHeader } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useReduceMotion } from '../../platform/accessibility/use-reduced-motion'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { HOME_EASE_OUT } from '../home-motion'
import type { NewChatState } from './use-new-chat'

const RISE_MS = 240
const FALL_MS = 180

// The panel rises from the bar and sinks back into it; written out as the native bundle has no presets.
function riseIn(values: EntryAnimationsValues) {
  'worklet'
  return {
    initialValues: { opacity: 0, transform: [{ translateY: values.targetHeight / 3 }] },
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
      transform: [{ translateY: withTiming(values.currentHeight / 3, { duration: FALL_MS }) }]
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
 * New chat's choices, over the menu and just above its bar, whose New chat button becomes Start chat
 * in the same place: with the assistant picked already, a second tap there starts its chat.
 */
export function MobileNewChatPanel(props: {
  chat: NewChatState
  /** More than one computer is paired, so each bot says which it runs on. */
  nameComputers: boolean
  /** Absent while no computer is connected to start a workspace on. */
  onNewProject?: () => void
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const drawer = useThemedStyles(bottomDrawerStylesSheet)
  const reduceMotion = useReduceMotion()
  const { chat } = props
  return (
    <>
      <Animated.View
        style={drawer.backdrop}
        entering={fadeIn}
        exiting={fadeOut}
        pointerEvents="box-none"
      >
        <Pressable
          style={drawer.backdropPressable}
          accessibilityRole="button"
          accessibilityLabel={t('common.close', 'Close')}
          onPress={chat.hide}
        />
      </Animated.View>
      <Animated.View
        style={styles.panel}
        entering={reduceMotion ? fadeIn : riseIn}
        exiting={reduceMotion ? fadeOut : sinkOut}
        accessibilityViewIsModal
      >
        <ScrollView
          contentContainerStyle={styles.content}
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.title} accessibilityRole="header">
            {t('home.newChat.title', 'New chat')}
          </Text>
          <SectionHeader title={t('home.newChat.withBot', 'With a bot')} first />
          {chat.bots.length === 0 ? (
            <Text style={styles.note}>
              {t('home.newChat.noBots', 'No bot is on a connected computer right now.')}
            </Text>
          ) : (
            <ListGroup separatorInset={spacing.lg}>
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
                  leading={<MobileBotAvatar avatar={mobileBotAvatarSource(row.bot)} size={24} />}
                  selected={chat.picked?.key === row.key}
                  accessibilityRole="radio"
                  onPress={() => chat.pickBot(row)}
                />
              ))}
            </ListGroup>
          )}
          {chat.picked && chat.agents.length > 0 ? (
            <>
              <SectionHeader title={t('home.newChat.agent', 'Agent')} />
              <ListGroup separatorInset={spacing.lg}>
                {chat.agents.map((agent, index) => (
                  <ListRow
                    key={agent}
                    title={botAgentLabel(agent)}
                    subtitle={
                      index === 0
                        ? t('home.newChat.botDefault', 'What this bot runs on')
                        : undefined
                    }
                    subtitleLines={1}
                    leading={<MobileAgentIcon agentId={agent} size={18} />}
                    selected={chat.agent === agent}
                    accessibilityRole="radio"
                    onPress={() => chat.pickAgent(agent)}
                  />
                ))}
              </ListGroup>
            </>
          ) : null}
          {props.onNewProject ? (
            <>
              <SectionHeader title={t('home.newChat.orProject', 'Or in a project')} />
              <ListGroup>
                <ListRow
                  title={t('home.newChat.newWorkspace', 'New workspace…')}
                  subtitle={t(
                    'home.newChat.newWorkspaceHint',
                    'Pick the computer, project and agent'
                  )}
                  subtitleLines={1}
                  leading={<FolderGit2 size={18} color={colors.textSecondary} />}
                  navigates
                  onPress={props.onNewProject}
                />
              </ListGroup>
            </>
          ) : null}
        </ScrollView>
      </Animated.View>
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  panel: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.sm,
    maxHeight: '75%',
    borderRadius: radii.floating,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.floatingCardBorder,
    backgroundColor: colors.sheetSurface,
    overflow: 'hidden'
  },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.md },
  title: { ...type.detailTitle, color: colors.textPrimary, paddingHorizontal: spacing.xs },
  note: { ...type.footnote, color: colors.textSecondary, paddingHorizontal: spacing.lg }
}))
