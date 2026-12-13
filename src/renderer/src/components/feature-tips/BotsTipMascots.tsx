import { useEffect, useState, type JSX } from 'react'
import { BOT_MASCOT_URLS } from '@/components/bots/bot-mascots'
import { on } from './bots-tip-pieces'

// Why: they rise once the dialog has settled from its 200 ms open.
const RISE_AFTER_MS = 260

const PAW_PATH =
  'M3 9c0-5 4-8 12-8s12 3 12 8c0 4-2 7-5 7-1.5 0-2.4-1-3.3-1s-1.8 1-3.7 1-2.8-1-3.7-1-1.8 1-3.3 1C5 16 3 13 3 9Z'

function Paw({
  left,
  width,
  height,
  rotate,
  fill,
  tapping
}: {
  left: number
  width: number
  height: number
  rotate: number
  fill: string
  tapping: boolean
}): JSX.Element {
  return (
    <span
      className="bt-paw"
      data-state={tapping ? 'tap' : 'rest'}
      style={{ left, top: 0, width, height, transform: `rotate(${rotate}deg)` }}
    >
      <span className="bt-paw-press">
        <i className="bt-paw-shadow" />
        <svg viewBox="0 0 30 18" preserveAspectRatio="none">
          <path d={PAW_PATH} fill={fill} />
          <path
            className="bt-paw-sheen"
            d="M6 6c2-2.6 5-3.6 9-3.6"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      </span>
    </span>
  )
}

/**
 * Two of the bots peeking over the dialog's top edge: bodies behind it, flippers over its edge. The
 * walrus's flippers tap as page 1's messages land. Still under reduced motion.
 */
export function BotsTipMascots({
  open,
  tapping,
  reducedMotion
}: {
  open: boolean
  tapping: boolean
  reducedMotion: boolean
}): JSX.Element {
  const [risen, setRisen] = useState(false)
  useEffect(() => {
    if (!open) {
      setRisen(false)
      return
    }
    if (reducedMotion) {
      setRisen(true)
      return
    }
    const id = window.setTimeout(() => setRisen(true), RISE_AFTER_MS)
    return () => window.clearTimeout(id)
  }, [open, reducedMotion])
  return (
    <div aria-hidden>
      <div className="bt-mascot-bodies" data-mascots {...on(risen)}>
        <span className="bt-mk bt-mk-walrus">
          <img src={BOT_MASCOT_URLS.F05} alt="" draggable={false} />
        </span>
        <span className="bt-mk bt-mk-penguin">
          <img src={BOT_MASCOT_URLS.F14} alt="" draggable={false} />
        </span>
      </div>
      <div className="bt-mascot-paws" data-mascots {...on(risen)}>
        <span className="bt-mk bt-mk-walrus-paws">
          <Paw left={0} width={30} height={18} rotate={-8} fill="#743d28" tapping={tapping} />
          <Paw left={78} width={30} height={18} rotate={8} fill="#743d28" tapping={tapping} />
        </span>
      </div>
    </div>
  )
}
