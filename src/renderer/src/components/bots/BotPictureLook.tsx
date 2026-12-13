// A mascot's look under the picture carousel: its tile color.
import { Plus } from 'lucide-react'
import { ColorPicker } from '@/components/ui/color-picker'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { BotMascotId } from '../../../../shared/bot-avatar'
import { BOT_AVATAR_COLORS, BOT_MASCOT_SWATCHES } from '../../../../shared/bots/bot-avatar-color'

const SWATCH_CLASS =
  'size-4 cursor-pointer rounded-full border border-black/10 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:border-white/15'
const PICKED_CLASS = 'ring-2 ring-foreground ring-offset-2 ring-offset-popover'

/** The mascot's tile color: its own swatch (no color saved), the palette, then any color. */
function BotPictureColors({
  mascot,
  color,
  onChange
}: {
  mascot: BotMascotId
  color: string | null
  onChange: (color: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const own = BOT_MASCOT_SWATCHES[mascot]
  const current = color ?? own
  const isCustom = color !== null && !BOT_AVATAR_COLORS.some((swatch) => swatch === color)
  const names: Record<(typeof BOT_AVATAR_COLORS)[number], string> = {
    '#b3dbf4': t('bots.new.colorSky', 'Sky'),
    '#ffffff': t('bots.new.colorWhite', 'White'),
    '#c9b8e8': t('bots.new.colorLavender', 'Lavender'),
    '#f4c4cf': t('bots.new.colorPink', 'Pink'),
    '#f8cfa8': t('bots.new.colorPeach', 'Peach'),
    '#f6e3a1': t('bots.new.colorButter', 'Butter'),
    '#c5dfb5': t('bots.new.colorSage', 'Sage'),
    '#b5e3d8': t('bots.new.colorMint', 'Mint'),
    '#8fa3b8': t('bots.new.colorSlate', 'Slate'),
    '#3a3f4b': t('bots.new.colorGraphite', 'Graphite'),
    '#1f2126': t('bots.new.colorInk', 'Ink')
  }
  return (
    <div
      role="group"
      aria-label={t('bots.new.pictureColor', 'Background color')}
      className="contents"
    >
      <button
        type="button"
        aria-label={t('bots.new.colorMascot', 'Mascot color')}
        aria-pressed={color === null}
        style={{ backgroundColor: own }}
        onClick={() => onChange(null)}
        className={cn(SWATCH_CLASS, color === null && PICKED_CLASS)}
      />
      {BOT_AVATAR_COLORS.map((swatch) => (
        <button
          key={swatch}
          type="button"
          aria-label={names[swatch]}
          aria-pressed={swatch === color}
          style={{ backgroundColor: swatch }}
          onClick={() => onChange(swatch)}
          className={cn(SWATCH_CLASS, swatch === color && PICKED_CLASS)}
        />
      ))}
      {isCustom ? (
        <span
          aria-hidden
          style={{ backgroundColor: current }}
          className={cn(
            'size-4 rounded-full border border-black/10 dark:border-white/15',
            PICKED_CLASS
          )}
        />
      ) : null}
      <Tooltip>
        <ColorPicker
          value={current}
          onChange={(next) => onChange(next.toLowerCase())}
          label={t('bots.new.pictureColorCustom', 'Custom color')}
          selected={isCustom}
          trigger={
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={t('bots.new.pictureColorCustom', 'Custom color')}
                className="flex size-4 cursor-pointer items-center justify-center rounded-full border border-border bg-muted text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <Plus className="size-3" />
              </button>
            </TooltipTrigger>
          }
        />
        <TooltipContent side="bottom" sideOffset={4}>
          {t('bots.new.pictureColorCustom', 'Custom color')}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}

/** The mascot's look under the carousel: its tile color. */
export function BotPictureLook({
  mascot,
  color,
  onColorChange
}: {
  mascot: BotMascotId
  color: string | null
  onColorChange: (color: string | null) => void
}): React.JSX.Element {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
      <BotPictureColors mascot={mascot} color={color} onChange={onColorChange} />
    </div>
  )
}
