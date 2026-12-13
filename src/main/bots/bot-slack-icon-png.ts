// Just enough PNG for the host to draw a mascot's Slack icon without a window: it reads the 8-bit palette
// art Orca ships (and RGB or RGBA) and writes the opaque RGB icon. zlib's async calls keep the event loop free.
import { promisify } from 'node:util'
import { crc32, deflate, inflate } from 'node:zlib'

const inflateAsync = promisify(inflate)
const deflateAsync = promisify(deflate)

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PALETTE = 3
// Bytes per pixel by color type: RGB, palette index, RGBA.
const BYTES_PER_PIXEL: Record<number, number> = { 2: 3, [PALETTE]: 1, 6: 4 }

/** Straight (not premultiplied) RGBA pixels, row by row. */
export type RgbaImage = { width: number; height: number; rgba: Uint8Array }

function paeth(left: number, up: number, upLeft: number): number {
  const p = left + up - upLeft
  const pa = Math.abs(p - left)
  const pb = Math.abs(p - up)
  const pc = Math.abs(p - upLeft)
  return pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft
}

// Undoes each row's filter in place; `bpp` is bytes per pixel, `stride` bytes per row.
function unfilter(data: Buffer, height: number, stride: number, bpp: number): Uint8Array {
  const out = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = data[y * (stride + 1)]
    const row = y * stride
    const from = y * (stride + 1) + 1
    for (let x = 0; x < stride; x++) {
      const raw = data[from + x] ?? 0
      const left = x >= bpp ? (out[row + x - bpp] ?? 0) : 0
      const up = y > 0 ? (out[row - stride + x] ?? 0) : 0
      const upLeft = x >= bpp && y > 0 ? (out[row - stride + x - bpp] ?? 0) : 0
      const predicted =
        filter === 0
          ? 0
          : filter === 1
            ? left
            : filter === 2
              ? up
              : filter === 3
                ? (left + up) >> 1
                : filter === 4
                  ? paeth(left, up, upLeft)
                  : -1
      if (predicted < 0) {
        throw new Error(`PNG row filter ${String(filter)} is not one PNG defines`)
      }
      out[row + x] = (raw + predicted) & 0xff
    }
  }
  return out
}

/** Reads an 8-bit, non-interlaced palette (with its transparency), RGB or RGBA PNG; anything else throws. */
export async function decodePng(png: Uint8Array): Promise<RgbaImage> {
  const bytes = Buffer.from(png.buffer, png.byteOffset, png.byteLength)
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error('Not a PNG')
  }
  let width = 0
  let height = 0
  let colorType = -1
  let palette: Buffer | null = null
  let alphas: Buffer | null = null
  const idat: Buffer[] = []
  for (let at = 8; at + 8 <= bytes.length;) {
    const length = bytes.readUInt32BE(at)
    const type = bytes.toString('latin1', at + 4, at + 8)
    const body = bytes.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      colorType = body.readUInt8(9)
      if (body.readUInt8(8) !== 8 || body.readUInt8(12) !== 0 || !BYTES_PER_PIXEL[colorType]) {
        throw new Error('Only 8-bit, non-interlaced palette, RGB or RGBA PNGs are read')
      }
    } else if (type === 'PLTE') {
      palette = body
    } else if (type === 'tRNS') {
      alphas = body
    } else if (type === 'IDAT') {
      idat.push(body)
    } else if (type === 'IEND') {
      break
    }
    at += 12 + length
  }
  const bpp = BYTES_PER_PIXEL[colorType] ?? 0
  const pixels = unfilter(await inflateAsync(Buffer.concat(idat)), height, width * bpp, bpp)
  if (bpp === 4) {
    return { width, height, rgba: pixels }
  }
  if (colorType === PALETTE && !palette) {
    throw new Error('A palette PNG has no palette')
  }
  const rgba = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    if (palette && colorType === PALETTE) {
      const entry = pixels[i] ?? 0
      rgba.set(palette.subarray(entry * 3, entry * 3 + 3), i * 4)
      rgba[i * 4 + 3] = alphas && entry < alphas.length ? (alphas[entry] ?? 255) : 255
    } else {
      rgba.set(pixels.subarray(i * 3, i * 3 + 3), i * 4)
      rgba[i * 4 + 3] = 255
    }
  }
  return { width, height, rgba }
}

function chunk(type: string, data: Buffer): Buffer {
  const framed = Buffer.alloc(12 + data.length)
  framed.writeUInt32BE(data.length, 0)
  framed.write(type, 4, 'latin1')
  data.copy(framed, 8)
  framed.writeUInt32BE(crc32(framed.subarray(4, 8 + data.length)) >>> 0, 8 + data.length)
  return framed
}

/** Writes opaque RGB pixels (3 bytes each, row by row) as an 8-bit RGB PNG. */
export async function encodeRgbPng(
  width: number,
  height: number,
  rgb: Uint8Array
): Promise<Buffer> {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.writeUInt8(8, 8)
  header.writeUInt8(2, 9)
  const stride = width * 3
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    // Filter 0 (none) starts each row.
    raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  }
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', await deflateAsync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ])
}
