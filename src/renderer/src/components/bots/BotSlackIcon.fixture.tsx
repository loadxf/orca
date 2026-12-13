import { useEffect, useState } from 'react'
import { defineFixture, type ComponentFixture } from '../../component-fixtures/component-fixture'
import type { BotMascotId } from '../../../../shared/bot-avatar'
import { BotAvatar } from './BotAvatar'
import { drawBotSlackIcon } from './bot-slack-icon-raster'

type Look = { id: BotMascotId; color: string | null }

// Each row: the in-app picture and the exact 512 px PNG Slack gets for it.
function SlackIconRow({ look }: { look: Look }): React.JSX.Element {
  const [png, setPng] = useState<string | null>(null)
  useEffect(() => {
    void drawBotSlackIcon(look.id, look.color).then(setPng)
  }, [look])
  return (
    <div className="flex items-end gap-4">
      <figure className="flex flex-col items-center gap-1">
        <BotAvatar
          bot={{
            id: look.id,
            hostId: 'local',
            name: look.id,
            avatar: `mascot:${look.id}`,
            avatarColor: look.color
          }}
          className="size-32 rounded-2xl"
        />
        <figcaption className="text-xs text-muted-foreground">In Orca</figcaption>
      </figure>
      <figure className="flex flex-col items-center gap-1">
        {png ? <img src={`data:image/png;base64,${png}`} alt="" className="size-64" /> : null}
        <figcaption className="text-xs text-muted-foreground">
          In Slack (the PNG sent, 512 px at 2x)
        </figcaption>
      </figure>
    </div>
  )
}

function row(look: Look): ComponentFixture {
  return defineFixture({
    width: 720,
    render: () => (
      <div className="p-3">
        <SlackIconRow look={look} />
      </div>
    ),
    // The pictures are read on first draw; wait for them and the PNG.
    interact: () => new Promise((resolve) => setTimeout(resolve, 4000))
  })
}

export const plain = row({ id: 'F01', color: null })
export const pink = row({ id: 'F15', color: '#f4c4cf' })
export const dark = row({ id: 'F14', color: '#1f2126' })
