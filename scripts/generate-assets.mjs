import sharp from 'sharp'
import { mkdir, access, readFile } from 'node:fs/promises'
import path from 'node:path'

const logo = path.resolve('assets', 'icon-only.png')
async function exists(file) {
  try { await access(file); return true }
  catch (error) { if (error.code === 'ENOENT') return false; throw error }
}
async function resize(file, width, height = width, fit = 'cover') {
  await mkdir(path.dirname(file), { recursive: true })
  await sharp(logo).flatten({ background: '#F7F8F2' }).resize(width, height, { fit, background: '#F7F8F2' }).png().toFile(file)
}
await resize(path.join('public', 'icon-192.png'), 192)
await resize(path.join('public', 'icon-512.png'), 512)
const android = path.join('android', 'app', 'src', 'main', 'res')
if (await exists(android)) {
  for (const [density, icon, foreground] of [['mdpi',48,108],['hdpi',72,162],['xhdpi',96,216],['xxhdpi',144,324],['xxxhdpi',192,432]]) {
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png']) await resize(path.join(android, `mipmap-${density}`, name), icon)
    // Adaptive foreground includes padding to keep the artwork inside the safe zone.
    const scaled = await sharp(logo).resize(Math.round(foreground * 0.64)).png().toBuffer()
    await sharp({ create: { width: foreground, height: foreground, channels: 4, background: '#F7F8F2' } })
      .composite([{ input: scaled, gravity: 'centre' }]).png().toFile(path.join(android, `mipmap-${density}`, 'ic_launcher_foreground.png'))
  }
  for (const directory of ['drawable', 'drawable-land-hdpi', 'drawable-land-mdpi', 'drawable-land-xhdpi', 'drawable-land-xxhdpi', 'drawable-land-xxxhdpi', 'drawable-port-hdpi', 'drawable-port-mdpi', 'drawable-port-xhdpi', 'drawable-port-xxhdpi', 'drawable-port-xxxhdpi']) {
    if (await exists(path.join(android, directory))) {
      const image = await sharp(logo).resize(360).png().toBuffer()
      await sharp({ create: { width: 1920, height: 1920, channels: 4, background: '#F7F8F2' } }).composite([{ input: image, gravity: 'centre' }]).png().toFile(path.join(android, directory, 'splash.png'))
    }
  }
  console.log('Generated Android launcher icons and splash artwork.')
} else console.log('Android project not present; generated web assets only for that target.')
const ios = path.join('ios', 'App', 'App', 'Assets.xcassets')
if (await exists(ios)) {
  for (const [set, splash] of [['AppIcon.appiconset', false], ['Splash.imageset', true]]) {
    const contents = JSON.parse(await readFile(path.join(ios, set, 'Contents.json'), 'utf8'))
    for (const image of contents.images) {
      if (!image.filename) continue
      const size = splash ? 2732 : Math.round(Number(image.size?.split('x')[0] ?? 1024) * Number(image.scale?.replace('x','') ?? 1))
      if (splash) {
        const artwork = await sharp(logo).resize(500).png().toBuffer()
        await sharp({ create: { width: size, height: size, channels: 4, background: '#F7F8F2' } }).composite([{ input: artwork, gravity: 'centre' }]).png().toFile(path.join(ios, set, image.filename))
      } else await resize(path.join(ios, set, image.filename), size)
    }
  }
  console.log('Generated iOS app icons and splash artwork.')
} else console.log('iOS project not present; generated web assets only for that target.')
console.log('Generated PWA icons from the supplied LAAG logo.')
