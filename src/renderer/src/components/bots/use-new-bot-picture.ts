// A new bot's picture before it exists: a random mascot, or an upload saved once the bot is made.
// New bot and Import from another app share it.
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { uploadBotAvatar } from '@/lib/bot-catalog'
import { useBotHostHas } from '@/lib/bot-host-status'
import { BOTS_AVATAR_COLOR_RUNTIME_CAPABILITY } from '../../../../shared/bot-runtime-capabilities'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { BOT_MASCOT_IDS, botMascotIdFrom, mascotAvatar } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import { botErrorMessage } from './bot-presentation'
import type { BotMascotPicture } from './bot-mascots'
import { pictureTintFor } from './avatar-picture-tint'
import { botMascotTile, DEFAULT_BOT_AVATAR_COLOR } from '../../../../shared/bots/bot-avatar-color'
import {
  generatedPictureDescription,
  keepSavedPictureDescription
} from './generated-avatar-descriptions'
import { pictureMascotIndex, type BotPictureCustom, type BotPictureValue } from './BotPicturePicker'
import { noteBotPictureChoice } from './bot-picture-ops'
import { newAvatarDraftKey } from './use-avatar-generation'
import type { GenerateFaceDraft } from './AvatarGenerateFace'

// Opens on a random mascot, or the one a proposal chose, so no bot is created without a picture.
function firstMascot(chosen: string | undefined): BotPictureValue {
  const id = chosen ? botMascotIdFrom(chosen) : null
  return {
    kind: 'mascot',
    index: id ? BOT_MASCOT_IDS.indexOf(id) : Math.floor(Math.random() * BOT_MASCOT_IDS.length)
  }
}

/** The New bot dialog's band: a mascot's tile color, or an upload's background read when it was taken in;
 *  null for an upload whose edge is transparent. */
export function newBotPictureBand(
  picture: Pick<NewBotPicture, 'shownUpload' | 'mascot'>
): string | null {
  if (picture.shownUpload) {
    return pictureTintFor(picture.shownUpload)
  }
  return picture.mascot
    ? botMascotTile(picture.mascot.id, picture.mascot.color)
    : DEFAULT_BOT_AVATAR_COLOR
}

/** An uploaded picture, placed just after the mascot it was chosen from. */
type NewBotUpload = { png: string; after: number }

export type NewBotPicture = {
  /** For BotPicturePicker. */
  value: BotPictureValue
  custom: BotPictureCustom | null
  descriptionDraft: GenerateFaceDraft
  onChange: (value: BotPictureValue) => void
  onUpload: (png: string, after: number) => void
  /** A picture taken by paste, drop or upload: it replaces the custom one in place, or lands beside the
   *  mascot shown. */
  placeUpload: (png: string) => void
  /** The mascot's tile color; null is the mascot's own swatch. */
  color: string | null
  /** Absent when the host can't store a color. */
  onColorChange?: (color: string | null) => void
  /** The upload shown, as an image URL; null when a mascot is. */
  src: string | null
  /** The mascot shown on its tile color; null when an upload is. */
  mascot: BotMascotPicture | null
  /** createBot's `avatar`: the mascot shown, or the one before an upload, which the bot keeps if the upload is refused. */
  avatar: string
  /** createBot's `avatarColor`: set only when a mascot is shown on another color. */
  avatarColor: string | undefined
  /** The upload shown, as base64 PNG; null when a mascot is. */
  shownUpload: string | null
  /** Whether the owner changed anything — a pick, upload, color or typed description — so
   *  leaving must confirm the discard. */
  dirty: boolean
  /** Saves an upload to the bot just made; the bot as it is afterwards. */
  saveUpload: (bot: Bot) => Promise<Bot>
  reset: () => void
  /** Names the mascot and color choices in the picture ledger, so a picture still being generated
   *  doesn't land on top of a newer one. */
  choiceKey: string
}

/** Whether the host saves a tile color with a new bot. */
export function useNewBotHostLooks(hostId: ExecutionHostId): { colors: boolean } {
  return { colors: useBotHostHas(hostId, BOTS_AVATAR_COLOR_RUNTIME_CAPABILITY) }
}

/** `initialUpload` (base64 PNG) opens on that picture, placed first, as a shared bot's own; `look` opens
 *  the mascot on a shared bot's tile color; `host` says whether the host stores it. */
export function useNewBotPicture(
  host: { colors: boolean },
  mascot?: string,
  initialUpload?: string,
  look?: { color?: string }
): NewBotPicture {
  const t = useTranslate()
  const [choiceKey] = useState(newAvatarDraftKey)
  const [dirty, setDirty] = useState(false)
  const [value, setValue] = useState<BotPictureValue>(() =>
    initialUpload ? { kind: 'custom' } : firstMascot(mascot)
  )
  const [picked, setColor] = useState<string | null>(look?.color ?? null)
  const [description, setDescription] = useState('')
  const color = host.colors ? picked : null
  const [upload, setUpload] = useState<NewBotUpload | null>(() =>
    initialUpload ? { png: initialUpload, after: -1 } : null
  )
  const custom = upload && {
    src: `data:image/png;base64,${upload.png}`,
    fallback: '',
    after: upload.after,
    description:
      generatedPictureDescription(upload.png) ?? t('bots.new.pictureUpload', 'Your image')
  }
  const showingUpload = value.kind === 'custom' && upload !== null
  const mascotId = BOT_MASCOT_IDS[pictureMascotIndex(value, custom)] ?? BOT_MASCOT_IDS[0]
  return {
    value,
    custom,
    descriptionDraft: {
      value: description,
      onChange: (next) => {
        setDirty(true)
        setDescription(next)
      }
    },
    onChange: (next) => {
      noteBotPictureChoice(choiceKey)
      setDirty(true)
      setValue(next)
    },
    onUpload: (png, after) => {
      setDirty(true)
      setUpload({ png, after })
      setValue({ kind: 'custom' })
    },
    placeUpload: (png) => {
      setDirty(true)
      setUpload({
        png,
        after: showingUpload && upload ? upload.after : pictureMascotIndex(value, custom)
      })
      setValue({ kind: 'custom' })
    },
    color,
    onColorChange: host.colors
      ? (next) => {
          noteBotPictureChoice(choiceKey)
          setDirty(true)
          setColor(next)
        }
      : undefined,
    src: showingUpload && custom ? custom.src : null,
    mascot: showingUpload ? null : { id: mascotId, color },
    avatar: mascotAvatar(mascotId),
    avatarColor: showingUpload || !color ? undefined : color,
    shownUpload: showingUpload ? upload.png : null,
    dirty,
    saveUpload: async (bot) =>
      showingUpload
        ? // Settings can try again if the upload is refused.
          uploadBotAvatar(bot, upload.png).then(
            (saved) => {
              keepSavedPictureDescription(saved, upload.png)
              return saved
            },
            (error: unknown) => {
              toast.error(botErrorMessage(error))
              return bot
            }
          )
        : bot,
    reset: () => {
      setDirty(false)
      setDescription('')
      setColor(look?.color ?? null)
      setValue(initialUpload ? { kind: 'custom' } : firstMascot(mascot))
      setUpload(initialUpload ? { png: initialUpload, after: -1 } : null)
    },
    choiceKey
  }
}
