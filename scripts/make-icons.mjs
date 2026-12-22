// Renders the app icon SVGs in resources/icons into PNGs and Windows .ico files, one per product.
// Run with Electron (no extra dependency, no window on screen):
//   node_modules\.bin\electron scripts/make-icons.mjs
// Sizes up to 32 px come from the simplified "-small" drawing so the dial stays readable.
// It also makes the Store package's images (resources/appx) from kadran-pdf.svg:
// the logos fill their square, the tiles show the icon at two thirds of their
// height, centred on a transparent ground (the wide tile too).
import { app, BrowserWindow } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const resources = join(dirname(fileURLToPath(import.meta.url)), '..', 'resources')
const dir = join(resources, 'icons')
const appxDir = join(resources, 'appx')
const NAMES = ['pdf', 'photo', 'vector', 'layout', 'motion', 'gallery', 'payroll', 'ebelge', 'udf', 'disk', 'hub'].map((p) => `kadran-${p}`)
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const SMALL_MAX = 32
const TILE = 2 / 3
/** The Store package's images: [file, width, height, icon size]. */
const APPX = [
  ['StoreLogo', 50, 50, 50],
  ['Square44x44Logo', 44, 44, 44],
  ['SmallTile', 71, 71, Math.round(71 * TILE)],
  ['Square150x150Logo', 150, 150, Math.round(150 * TILE)],
  ['Wide310x150Logo', 310, 150, Math.round(150 * TILE)],
  ['LargeTile', 310, 310, Math.round(310 * TILE)]
]

function svgUrl(file) {
  return 'data:image/svg+xml;base64,' + readFileSync(join(dir, file)).toString('base64')
}

// A width x height PNG with the drawing `icon` px square in its centre (all of it by default).
async function render(win, url, width, height = width, icon = Math.min(width, height)) {
  const x = Math.round((width - icon) / 2)
  const y = Math.round((height - icon) / 2)
  const dataUrl = await win.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = ${width}
      c.height = ${height}
      const g = c.getContext('2d')
      g.imageSmoothingQuality = 'high'
      g.drawImage(img, ${x}, ${y}, ${icon}, ${icon})
      resolve(c.toDataURL('image/png'))
    }
    img.onerror = () => reject(new Error('svg failed to load'))
    img.src = ${JSON.stringify(url)}
  })`)
  return Buffer.from(dataUrl.split(',')[1], 'base64')
}

// An .ico whose entries are PNGs (supported since Windows Vista).
function ico(pngs) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)
  const entries = []
  let offset = 6 + 16 * pngs.length
  for (const { size, png } of pngs) {
    const e = Buffer.alloc(16)
    e.writeUInt8(size >= 256 ? 0 : size, 0)
    e.writeUInt8(size >= 256 ? 0 : size, 1)
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(png.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += png.length
    entries.push(e)
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.png)])
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } })
  await win.loadURL('data:text/html,<!doctype html><title>icons</title>')
  for (const name of NAMES) {
    const full = svgUrl(`${name}.svg`)
    const small = svgUrl(`${name}-small.svg`)
    const pngs = []
    for (const size of SIZES) {
      const png = await render(win, size <= SMALL_MAX ? small : full, size)
      pngs.push({ size, png })
    }
    writeFileSync(join(dir, `${name}.ico`), ico(pngs))
    writeFileSync(join(dir, `${name}.png`), pngs.find((p) => p.size === 256).png)
    console.log(`wrote ${name}.ico (${SIZES.join(', ')}) and ${name}.png`)
  }
  mkdirSync(appxDir, { recursive: true })
  const pdf = svgUrl('kadran-pdf.svg')
  for (const [file, width, height, icon] of APPX) {
    writeFileSync(join(appxDir, `${file}.png`), await render(win, pdf, width, height, icon))
    console.log(`wrote appx/${file}.png (${width}x${height})`)
  }
  app.quit()
})
