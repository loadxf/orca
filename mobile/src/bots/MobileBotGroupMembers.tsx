import { botFailureOutdatedPeer } from './bot-failure-message'
import { botGroupRefusalText } from './bot-group-refusal'
import { HostUpdateNotice } from '../host-update-notice/HostUpdateNotice'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Check, Users } from 'lucide-react-native'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { LIST_FACE_INSET, LIST_FACE_SLOT, ListGroup, ListRow } from '../components/list/ListGroup'
import { SettingsNote } from '../settings/settings-screen-frame'
import { TextField } from '../components/composer-input/TextField'
import { MobileBotAvatar } from './MobileBotAvatar'
import { MobileBotFaceStack } from './MobileBotFaceStack'
import { mobileBotAvatarSource } from './host-bot-row-facts'
import type { PhoneBot } from './host-bots-operations'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import type { BotGroup } from '../../../src/shared/bots/bot-group'
import { groupCreate, groupUpdate } from './bot-group-operations'
import { useBotPurposes } from './use-bot-purposes'
import { groupStylesSheet } from './mobile-bot-group-styles'
import {
  BOT_GROUP_NAME_MAX_LENGTH,
  botGroupMissing,
  botGroupNameSuggestion,
  botGroupPickOrder,
  botGroupUnchanged,
  projectRoomPick
} from '../../../src/shared/bots/bot-group-pick'
import { MAX_PROJECT_BOTS } from '../../../src/shared/fork-bots/fork-bots-settings-types'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useThemedStyles } from '../theme/themed-styles'

/** New group and Edit group in one sheet: a live picture, the name, then the bots to pick. */
export function MobileBotGroupMembers({
  group,
  bots,
  client,
  hostName,
  onClose,
  onSaved
}: {
  group?: BotGroup
  bots: readonly PhoneBot[]
  client: RpcClient
  /** The computer the group runs on, which its own bots are on. */
  hostName: string
  onClose: () => void
  onSaved: (group: BotGroup) => void
}) {
  const styles = useThemedStyles(groupStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  // In pick order: the picture and the suggested name follow it.
  const [selected, setSelected] = useState<string[]>(
    () => group?.members.map((member) => member.botId) ?? []
  )
  const [name, setName] = useState(group?.name ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [outdatedPeer, setOutdatedPeer] = useState<string | null>(null)
  const purposes = useBotPurposes(client)
  const savedIds = group?.members.map((member) => member.botId) ?? []
  const picked = botGroupPickOrder(savedIds, selected).flatMap(
    (id) => bots.find((bot) => bot.id === id) ?? []
  )
  // Bots on paired computers: the phone keeps them as they are, since a save without them keeps them.
  // They carry no `id`, so an uploaded picture, which is on that computer, shows as letters.
  const remote = group?.remoteMembers ?? []
  const suggestion = name
    ? null
    : suggestName(
        [...picked, ...remote].map((bot) => bot.name),
        t
      )
  const missingKey = botGroupMissing(picked.length + remote.length, name, group !== undefined)
  const missing =
    remote.length > 0 && picked.length === 0
      ? t('bots.groups.needsLocalBot', 'This group needs at least one bot on this computer.')
      : missingKey === 'pickTwo'
        ? t('bots.groups.pickTwo', 'Pick 2 or more bots')
        : missingKey === 'pickOne'
          ? t('bots.groups.pickOne', 'Pick a bot')
          : missingKey === 'nameIt'
            ? t('bots.groups.nameIt', 'Name the group')
            : null
  const unchanged =
    group !== undefined &&
    botGroupUnchanged(
      { name: group.name, botIds: savedIds },
      name,
      picked.map((bot) => bot.id)
    )
  const defaultId = group?.replyMode.kind === 'bot' ? group.replyMode.botId : null
  // A project's room: its bots are the project's, so this only adds, and an add is the project's.
  const projectRoom = group?.projectRoom
  const projectLabel = projectRoom?.projectName || t('bots.groups.thisProject', 'this project')
  const { added, full } = projectRoomPick(savedIds, selected, MAX_PROJECT_BOTS)
  const locked = (id: string) => projectRoom !== undefined && savedIds.includes(id)
  const toggle = (id: string) => {
    if (locked(id) || (full && projectRoom !== undefined && !selected.includes(id))) {
      return
    }
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    )
  }
  const save = async () => {
    if (busy || missing || unchanged) {
      return
    }
    setBusy(true)
    const botIds = picked.map((bot) => bot.id)
    try {
      const result = group
        ? groupUpdate.interpret(
            await groupUpdate.request(client, {
              groupId: group.id,
              revision: group.revision,
              // A room's name is left out when unchanged: it is the room's own, and renamed apart.
              ...(!projectRoom || name.trim() !== group.name ? { name: name.trim() } : {}),
              botIds
            })
          )
        : groupCreate.interpret(await groupCreate.request(client, { name: name.trim(), botIds }))
      onSaved(result.group)
    } catch (error) {
      setError(botGroupRefusalText(error, t))
      setOutdatedPeer(botFailureOutdatedPeer(error))
      setBusy(false)
    }
  }
  return (
    <BottomDrawer
      visible
      onClose={() => {
        if (!busy) {
          onClose()
        }
      }}
    >
      <SheetHeader
        title={
          group
            ? t('bots.groups.manageMembers', 'Manage members')
            : t('bots.groups.newGroup', 'New group')
        }
        leading={{
          label: t('bots.groups.cancel', 'Cancel'),
          onPress: onClose,
          disabled: busy
        }}
        trailing={{
          label: group ? t('bots.groups.save', 'Save') : t('bots.groups.create', 'Create'),
          onPress: () => void save(),
          disabled: missing !== null || unchanged,
          busy
        }}
      />
      <View style={styles.picture}>
        {/* Mounted while empty too, so the first face picked pops in like the rest. */}
        <MobileBotFaceStack
          slot={96}
          ringColor={colors.sheetSurface}
          pop
          faces={[
            ...picked.map((bot) => ({ id: bot.id, avatar: mobileBotAvatarSource(bot) })),
            ...remote.map((bot) => ({
              id: `${bot.environmentId}:${bot.botId}`,
              avatar: mobileBotAvatarSource(bot)
            }))
          ]}
        />
        {picked.length + remote.length === 0 ? (
          // The desktop dialog's empty picture, so the space reads as the group's picture to come.
          <View style={[styles.emptyPicture, styles.emptyPictureOver]}>
            <Users size={28} strokeWidth={1.5} color={colors.textMuted} />
          </View>
        ) : null}
      </View>
      <View style={styles.nameField}>
        <TextField
          value={name}
          onChangeText={setName}
          placeholder={t('bots.groups.namePlaceholder', 'Name your group')}
          maxLength={BOT_GROUP_NAME_MAX_LENGTH}
        />
        {suggestion ? (
          <Pressable accessibilityRole="button" onPress={() => setName(suggestion)}>
            <Text style={[styles.label, styles.centered, styles.suggestion]}>
              {t('bots.groups.useSuggestion', 'Use “{{name}}”', { name: suggestion })}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <ListGroup separatorInset={LIST_FACE_INSET}>
        {bots.map((bot) => {
          const checked = selected.includes(bot.id)
          return (
            <ListRow
              key={bot.id}
              title={bot.name}
              emphasis="content"
              // A member the project holds says so, beside its purpose when it has one.
              subtitle={
                purposes.get(bot.id) ??
                (locked(bot.id) ? t('bots.groups.inProject', 'In project') : undefined)
              }
              subtitleLines={1}
              subtitleNote={
                locked(bot.id) && purposes.get(bot.id)
                  ? { text: t('bots.groups.inProject', 'In project'), color: colors.textMuted }
                  : undefined
              }
              accessibilityLabel={
                locked(bot.id)
                  ? t(
                      'bots.groups.inProjectLabel',
                      '{{name}}, already in the project. Remove it in Project Settings, under Bots.',
                      { name: bot.name }
                    )
                  : undefined
              }
              leading={
                <MobileBotAvatar avatar={mobileBotAvatarSource(bot)} size={LIST_FACE_SLOT} />
              }
              accessory={
                checked ? (
                  <Check size={17} color={colors.textPrimary} strokeWidth={2.4} />
                ) : (
                  <View style={styles.checkSpace} />
                )
              }
              checked={checked}
              accessibilityRole="checkbox"
              disabled={busy || locked(bot.id) || (projectRoom !== undefined && full && !checked)}
              onPress={() => toggle(bot.id)}
            />
          )
        })}
      </ListGroup>
      {remote.length > 0 ? (
        // Kept as they are, so in a group of their own with no checks: none can be picked or dropped here.
        <View style={styles.remote}>
          <ListGroup separatorInset={LIST_FACE_INSET}>
            {remote.map((bot) => (
              <ListRow
                key={`${bot.environmentId}:${bot.botId}`}
                title={bot.name}
                emphasis="content"
                leading={
                  <MobileBotAvatar avatar={mobileBotAvatarSource(bot)} size={LIST_FACE_SLOT} />
                }
                subtitle={bot.computer}
                subtitleLines={1}
              />
            ))}
          </ListGroup>
          <SettingsNote>
            {t(
              'bots.groups.remoteOnComputer',
              'Add or remove bots from other computers in Orca on {{host}}.',
              { host: hostName }
            )}
          </SettingsNote>
        </View>
      ) : null}
      {projectRoom ? (
        <SettingsNote>
          {added.length > 0
            ? t(
                'bots.groups.projectRoomAdds',
                'Bots you add here are added to {{project}} for the whole project, not only this room. Remove bots or change who answers in Project Settings.',
                { project: projectLabel }
              )
            : t(
                'bots.groups.projectRoomNote',
                'This is the room for {{project}}. Add bots here to add them to the whole project. Remove bots or change who answers in Project Settings.',
                { project: projectLabel }
              )}
        </SettingsNote>
      ) : null}
      {projectRoom && full ? (
        <SettingsNote>
          {t('bots.groups.projectRoomFull', 'A project holds at most {{count}} bots.', {
            count: MAX_PROJECT_BOTS
          })}
        </SettingsNote>
      ) : null}
      {missing ? <SettingsNote>{missing}</SettingsNote> : null}
      {defaultId && !selected.includes(defaultId) ? (
        <SettingsNote>
          {t(
            'bots.groups.removingDefault',
            'Removing {{name}} changes Replies to Only when mentioned.',
            { name: bots.find((bot) => bot.id === defaultId)?.name }
          )}
        </SettingsNote>
      ) : null}
      {outdatedPeer ? (
        <ListGroup>
          <HostUpdateNotice
            variant="row"
            serverName={outdatedPeer}
            feature={t(
              'bots.groups.peerNeedsNewerOrca',
              'Adding its bots to a group needs a newer version.'
            )}
          />
        </ListGroup>
      ) : error ? (
        <SettingsNote error>{error}</SettingsNote>
      ) : null}
    </BottomDrawer>
  )
}

/** The shared suggestion, in the phone's words. */
function suggestName(
  names: readonly string[],
  t: ReturnType<typeof useMobileTranslation>
): string | null {
  const suggestion = botGroupNameSuggestion(names)
  if (!suggestion) {
    return null
  }
  const text =
    suggestion.key === 'suggestTwo'
      ? t('bots.groups.suggestTwo', '{{a}} & {{b}}', suggestion.values)
      : suggestion.key === 'suggestThree'
        ? t('bots.groups.suggestThree', '{{a}}, {{b}} & {{c}}', suggestion.values)
        : t('bots.groups.suggestMore', '{{a}}, {{b}} & {{count}} more', suggestion.values)
  return text.slice(0, BOT_GROUP_NAME_MAX_LENGTH)
}
