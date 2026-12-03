import { nativeImage, type NativeImage } from 'electron'

// The whale fills the production template's width, so dev images grow sideways instead of covering it.
const DEV_BADGE_ROWS = ['##..###.#.#', '#.#.#...#.#', '#.#.##..#.#', '#.#.#...#.#', '##..###..#.']
const BADGE_GAP = 1
const BADGE_SPAN = DEV_BADGE_ROWS[0].length + BADGE_GAP

/** Prepend template-black DEV pixels so macOS and attention tint preserve them; the base glyph is copied untouched and empty images stay unchanged. */
export function stampTrayDevBadge(base: NativeImage, scaleFactor = 1): NativeImage {
  const { width, height } = base.getSize()
  if (width <= 0 || height <= 0) {
    return base
  }

  const source = base.toBitmap({ scaleFactor })
  const sourceWidth = width * scaleFactor
  const pixelWidth = (width + BADGE_SPAN) * scaleFactor
  const pixelHeight = height * scaleFactor
  const bitmap = Buffer.alloc(pixelWidth * pixelHeight * 4)
  const glyphLeft = BADGE_SPAN * scaleFactor
  for (let y = 0; y < pixelHeight; y++) {
    source.copy(
      bitmap,
      (y * pixelWidth + glyphLeft) * 4,
      y * sourceWidth * 4,
      (y + 1) * sourceWidth * 4
    )
  }

  // Exact at 2x; an odd-height badge sits half a point high at 1x.
  const badgeTop = Math.floor((pixelHeight - DEV_BADGE_ROWS.length * scaleFactor) / 2)
  for (let row = 0; row < DEV_BADGE_ROWS.length; row++) {
    const pattern = DEV_BADGE_ROWS[row]
    for (let col = 0; col < pattern.length; col++) {
      if (pattern[col] !== '#') {
        continue
      }
      // Scale badge pixels so Retina and 1x keep the same physical size.
      for (let dy = 0; dy < scaleFactor; dy++) {
        for (let dx = 0; dx < scaleFactor; dx++) {
          const offset =
            ((badgeTop + row * scaleFactor + dy) * pixelWidth + col * scaleFactor + dx) * 4
          bitmap[offset] = 0x00
          bitmap[offset + 1] = 0x00
          bitmap[offset + 2] = 0x00
          bitmap[offset + 3] = 0xff
        }
      }
    }
  }

  return nativeImage.createFromBitmap(bitmap, { width: pixelWidth, height: pixelHeight })
}
