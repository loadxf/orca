import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import { bundledBotUploadSrc, useBotAvatarLook } from './bot-avatar-image'
import type { BotOnHost } from '@/lib/bot-hosts'
import { botFallback } from '../../../../shared/bots/bot-avatar-fallback'
import { parseBotAvatar } from '../../../../shared/bot-avatar'
import {
  DEFAULT_BOT_AVATAR_COLOR,
  isDarkBotAvatarColor
} from '../../../../shared/bots/bot-avatar-color'
import { BOT_MASCOT_RIM_URLS, BOT_MASCOT_URLS, type BotMascotPicture } from './bot-mascots'
import { useBotPictureGenerating } from './avatar-generation-requests'

/** The bot's picture, else its emoji, else its initial; veiled with a spinner while a new one is being
 *  made for it, from a picker open or closed. */
export function BotAvatar({
  bot,
  className,
  style
}: {
  bot: Pick<Bot, 'id' | 'name' | 'avatar' | 'avatarColor'> & BotOnHost
  className?: string
  style?: React.CSSProperties
}): React.JSX.Element {
  const look = useBotAvatarLook(bot)
  return (
    <BotAvatarTile
      src={look.src}
      mascot={look.mascot}
      fallback={botFallback(bot)}
      className={className}
      style={style}
      generating={useBotPictureGenerating(bot)}
    />
  )
}

/** A bot on another computer, using the picture its mail carried when the art is bundled here; a mascot
 *  shows on the default tile, since mail carries no color. */
export function CarriedBotAvatar({
  name,
  avatar,
  className
}: {
  name: string
  avatar: string | null
  className?: string
}): React.JSX.Element {
  const parsed = parseBotAvatar(avatar)
  const bundled = parsed?.kind === 'upload' ? bundledBotUploadSrc(parsed.version) : undefined
  return (
    <BotAvatarTile
      src={bundled ?? null}
      mascot={parsed?.kind === 'mascot' ? { id: parsed.id, color: null } : null}
      fallback={botFallback({ name, avatar })}
      className={className}
    />
  )
}

/** The tile itself, for a picture not yet saved to a bot (the New bot dialog): a mascot on its tile color,
 *  else `src`, else the fallback. */
export function BotAvatarTile({
  src,
  mascot = null,
  fallback,
  className,
  style,
  generating = false
}: {
  src: string | null
  mascot?: BotMascotPicture | null
  fallback: string
  className?: string
  style?: React.CSSProperties
  /** A new picture is being made: a light veil with a spinner, the current face still showing. */
  generating?: boolean
}): React.JSX.Element {
  const tile = mascot ? (mascot.color ?? DEFAULT_BOT_AVATAR_COLOR) : null
  return (
    <span
      aria-hidden
      style={tile ? { ...style, backgroundColor: tile } : style}
      className={cn(
        'relative flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted text-xs font-semibold text-foreground',
        (src || mascot) && 'border-0 bg-transparent',
        className
      )}
    >
      {mascot && tile ? (
        <>
          {/* The rim sits under the portrait, on a tile too dark for the portrait's own edge. */}
          {isDarkBotAvatarColor(tile) ? <MascotLayer src={BOT_MASCOT_RIM_URLS[mascot.id]} /> : null}
          <MascotLayer src={BOT_MASCOT_URLS[mascot.id]} />
        </>
      ) : src ? (
        <img src={src} alt="" draggable={false} className="size-full object-cover" />
      ) : (
        fallback
      )}
      {generating ? <BotPictureGeneratingVeil /> : null}
    </span>
  )
}

function MascotLayer({ src }: { src: string }): React.JSX.Element {
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className="pointer-events-none absolute inset-0 size-full"
    />
  )
}

/** Over a picture being replaced by one still being made. */
export function BotPictureGeneratingVeil(): React.JSX.Element {
  return (
    <span className="absolute inset-0 flex items-center justify-center rounded-[inherit] bg-black/40 text-white">
      <LoadingSpinner className="size-1/2 max-h-4 max-w-4" />
    </span>
  )
}
