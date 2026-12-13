import { defineFixture } from '../../component-fixtures/component-fixture'
import { BOT_MASCOT_IDS } from '../../../../shared/bot-avatar'
import { cn } from '@/lib/class-names'
import { BotAvatarTile } from './BotAvatar'

// Every mascot at the sizes rows and chats draw it, cropped as each surface does, on a light and a dark tile.
const TILES = [
  { label: 'Default', color: null },
  { label: 'Ink', color: '#1f2126' }
] as const
const CROPS = [
  { label: '24 circle', className: 'size-6 rounded-full' },
  { label: '24 rounded', className: 'size-6 rounded-md' },
  { label: '32 circle', className: 'size-8 rounded-full' },
  { label: '32 rounded', className: 'size-8 rounded-lg' }
] as const

function MascotSizes(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-3 p-3 text-xs text-muted-foreground">
      {TILES.flatMap((tile) =>
        CROPS.map((crop) => (
          <div key={`${tile.label}-${crop.label}`} className="flex items-center gap-2">
            <span className="w-28 shrink-0">
              {tile.label} {crop.label}
            </span>
            {BOT_MASCOT_IDS.map((id) => (
              <BotAvatarTile
                key={id}
                src={null}
                mascot={{ id, color: tile.color }}
                fallback=""
                className={cn(crop.className)}
              />
            ))}
          </div>
        ))
      )}
    </div>
  )
}

export const sizes = defineFixture({
  width: 820,
  render: () => <MascotSizes />,
  // The pictures are read on first draw.
  interact: () => new Promise((resolve) => setTimeout(resolve, 1500))
})
