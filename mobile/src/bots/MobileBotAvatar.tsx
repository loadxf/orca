import { Image, StyleSheet, Text, View } from 'react-native'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { mobileBotAvatarSource, type MobileBotAvatarSource } from './host-bot-row-facts'
import { useNewestListedBot } from './host-bot-store'
import type { Bot } from '../../../src/shared/bot-types'
import { useBotAvatarUpload } from './bot-avatar-uploads'
import { mobileBotMascotAsset, mobileBotMascotRimAsset } from './mobile-bot-mascot-assets'
import { botMascotTile, isDarkBotAvatarColor } from '../../../src/shared/bots/bot-avatar-color'

/** A bot at the top of a page (create, identity, import, share); an inline one, beside rows, takes 48. */
export const BOT_HERO_FACE = 72
export const BOT_INLINE_FACE = 48

/** The bot's picture as the desktop sidebar draws it: a mascot, its upload, or its emoji or initial. */
export function MobileBotAvatar({
  avatar,
  size = 16,
  circular = false
}: {
  avatar: MobileBotAvatarSource
  size?: number
  circular?: boolean
}) {
  const styles = useThemedStyles(stylesSheet)
  const upload = useBotAvatarUpload(
    avatar.kind === 'upload' ? avatar.botId : null,
    avatar.kind === 'upload' ? avatar.avatar : null
  )
  const frame = { width: size, height: size, borderRadius: circular ? size / 2 : size / 4 }
  const picture = (uri: string) => (
    <Image source={{ uri }} style={[styles.tile, frame]} accessibilityIgnoresInvertColors />
  )
  if (avatar.kind === 'image') {
    return picture(avatar.uri)
  }
  if (upload) {
    return picture(upload)
  }
  if (avatar.kind !== 'mascot') {
    return (
      <View style={[styles.tile, frame]}>
        <Text style={[styles.letter, { fontSize: Math.round(size * 0.6) }]}>{avatar.text}</Text>
      </View>
    )
  }
  // The mascot pictures are transparent: their tile color goes behind, and on a dark one the light rim.
  const color = botMascotTile(avatar.id, avatar.color)
  // A bundled picture keeps its own pixel size unless told otherwise.
  const layer = { width: size, height: size }
  return (
    <View style={[styles.tile, frame, { backgroundColor: color }]}>
      {isDarkBotAvatarColor(color) ? (
        <Image
          source={mobileBotMascotRimAsset(avatar.id)}
          style={[StyleSheet.absoluteFill, layer]}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <Image
        source={mobileBotMascotAsset(avatar.id)}
        style={[StyleSheet.absoluteFill, layer]}
        accessibilityIgnoresInvertColors
      />
    </View>
  )
}

/** A listed bot's picture from its newest list read or edit, for a row holding an older copy of the bot. */
export function MobileListedBotAvatar(props: {
  /** The `hostBotsKey` of the list the row's copy came from. */
  hostKey: string
  bot: Pick<Bot, 'id' | 'name' | 'avatar' | 'avatarColor'>
  size: number
}) {
  return (
    <MobileBotAvatar
      avatar={mobileBotAvatarSource(useNewestListedBot(props.hostKey, props.bot))}
      size={props.size}
    />
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgRaised,
    overflow: 'hidden'
  },
  letter: {
    color: colors.textSecondary,
    fontWeight: '600'
  }
}))
