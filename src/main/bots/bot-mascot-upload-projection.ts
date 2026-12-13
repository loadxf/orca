// A phone app built before a mascot existed reads its id as unknown and draws the bot's initial, but it
// draws any upload, read with bots.avatar.read. Such a reader is listed each mascot it can't draw as an
// upload of the mascot's tile, drawn as the Slack icon is: tile color, the rim on a dark tile, the portrait.
// Only what it is listed changes; the saved bot, edit replies and every other reader keep the mascot.
import { createHash } from 'node:crypto'
import { parseBotAvatar, uploadAvatar, type BotMascotId } from '../../shared/bot-avatar'
import { botMascotTile } from '../../shared/bots/bot-avatar-color'
import type { Bot } from '../../shared/bot-types'
import type { BotController } from './bot-controller'
import { drawBotSlackIcon } from './bot-slack-icon-draw'

type MascotLook = Pick<Bot, 'avatar' | 'avatarColor'>
type ListedLook = MascotLook & Pick<Bot, 'avatarRevision' | 'avatarRevisionEpoch'>

// Recently drawn tiles, least recent first: a few bots' looks, each a few hundred KB.
const KEPT_TILES = 24
const tiles = new Map<string, Promise<{ png: Buffer; hash: string }>>()

function drawnTile(mascot: BotMascotId, tile: string): Promise<{ png: Buffer; hash: string }> {
  const key = `${mascot}${tile}`
  const kept = tiles.get(key)
  if (kept) {
    tiles.delete(key)
    tiles.set(key, kept)
    return kept
  }
  const drawing = drawBotSlackIcon(mascot, tile).then((png) => ({
    png,
    hash: createHash('sha256').update(png).digest('hex')
  }))
  tiles.set(key, drawing)
  // A failed drawing is drawn again by the next reader rather than kept.
  drawing.catch(() => {
    if (tiles.get(key) === drawing) {
      tiles.delete(key)
    }
  })
  for (const oldest of tiles.keys()) {
    if (tiles.size <= KEPT_TILES) {
      break
    }
    tiles.delete(oldest)
  }
  return drawing
}

function mascotOf(bot: MascotLook): BotMascotId | null {
  const parsed = parseBotAvatar(bot.avatar)
  return parsed?.kind === 'mascot' ? parsed.id : null
}

/** The bot's mascot tile as a PNG; null when its picture is not a mascot. */
export async function botMascotTilePng(bot: MascotLook): Promise<Buffer | null> {
  const mascot = mascotOf(bot)
  return mascot ? (await drawnTile(mascot, botMascotTile(mascot, bot.avatarColor))).png : null
}

/** `bots` as a reader that draws only the mascots in `draws` is listed them: any other mascot as its tile's
 *  upload. Its id names the drawing and the picture revision, so a reader that keeps one picture per id
 *  reads it again when either changes, even back to a look it was shown before. A tile that can't be drawn
 *  leaves its bot as it is, which that reader shows as the initial it showed before. */
export async function botsForMascotReader<T extends ListedLook>(
  bots: readonly T[],
  draws: ReadonlySet<string>
): Promise<T[]> {
  return Promise.all(
    bots.map(async (bot) => {
      const mascot = mascotOf(bot)
      if (!mascot || draws.has(mascot)) {
        return bot
      }
      try {
        const { hash } = await drawnTile(mascot, botMascotTile(mascot, bot.avatarColor))
        const look = `${hash}:${String(bot.avatarRevision ?? 0)}:${bot.avatarRevisionEpoch ?? ''}`
        const version = createHash('sha256').update(look).digest('hex').slice(0, 16)
        return { ...bot, avatar: uploadAvatar(version) }
      } catch (error) {
        console.warn('[bots] mascot tile for an older reader could not be drawn', mascot, error)
        return bot
      }
    })
  )
}

/** bots.list's bots for its caller: a phone names the mascots it draws (none, if it predates them). Other
 *  callers are this build's windows and CLI, or paired desktops, which are listed the saved pictures. */
export function botsListedTo<T extends ListedLook>(
  bots: readonly T[],
  clientKind: 'mobile' | 'runtime' | undefined,
  mascots: readonly string[] | undefined
): Promise<readonly T[]> {
  return clientKind === 'mobile'
    ? botsForMascotReader(bots, new Set(mascots))
    : Promise.resolve(bots)
}

/** bots.avatar.read's PNG, base64: the upload, or for a phone a mascot bot's tile, as bots.list sent it. */
export async function readBotPictureFor(
  bots: Pick<BotController, 'readAvatarImage' | 'list'>,
  botId: string,
  clientKind: 'mobile' | 'runtime' | undefined
): Promise<string | null> {
  const upload = await bots.readAvatarImage(botId)
  const bot = upload || clientKind !== 'mobile' ? null : bots.list().find((b) => b.id === botId)
  const png = bot ? await botMascotTilePng(bot) : upload
  return png?.toString('base64') ?? null
}
