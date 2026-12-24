// Makes the small pictures for the moving strip on the home page: each painting from cuisines/ with
// its grey backdrop turned white, so the food sits straight on the page.
// Run with: node scripts/whiten-home-strip.mjs
// It runs offline, in the Chromium that Playwright already installs; it calls no website or API.
import { chromium } from 'playwright'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const DESIGN = new URL('../src/designs/delivery-painted/', import.meta.url)
const SIZE = 224

const browser = await chromium.launch()
const page = await browser.newPage()
for (const file of readdirSync(new URL('home-strip/', DESIGN)).filter((f) => f.endsWith('.jpg'))) {
  const painting = readFileSync(new URL(`cuisines/${file}`, DESIGN)).toString('base64')
  const jpeg = await page.evaluate(
    async ({ painting, size }) => {
      const img = new Image()
      img.src = `data:image/jpeg;base64,${painting}`
      await img.decode()
      const W = img.naturalWidth
      const H = img.naturalHeight
      const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H })
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)
      const picture = ctx.getImageData(0, 0, W, H)
      const d = picture.data
      const grey = d[0] // the backdrop is one flat grey, give or take a few shades

      // How far a pixel is from the backdrop, on whichever of red, green and blue differs most.
      const apart = (i) => Math.max(...[0, 1, 2].map((c) => Math.abs(d[i * 4 + c] - grey)))

      // Spread in from the edges, so pale food and plates inside the dish are left alone.
      const backdrop = new Uint8Array(W * H)
      const queue = []
      const visit = (i) => {
        if (backdrop[i] || apart(i) > 12) return
        backdrop[i] = 1
        queue.push(i)
      }
      for (let x = 0; x < W; x++) [x, (H - 1) * W + x].forEach(visit)
      for (let y = 0; y < H; y++) [y * W, y * W + W - 1].forEach(visit)
      const spread = () => {
        while (queue.length) {
          const i = queue.pop()
          const x = i % W
          if (x > 0) visit(i - 1)
          if (x < W - 1) visit(i + 1)
          if (i >= W) visit(i - W)
          if (i < W * (H - 1)) visit(i + W)
        }
      }
      spread()
      // Gaps the edges can't reach, such as through a pot's handle: a patch of exactly the backdrop's
      // grey, which paint never is.
      const PATCH = 7
      for (let y = PATCH; y < H - PATCH; y++) {
        for (let x = PATCH; x < W - PATCH; x++) {
          let flat = !backdrop[y * W + x]
          for (let dy = -PATCH; dy <= PATCH && flat; dy++)
            for (let dx = -PATCH; dx <= PATCH && flat; dx++) flat = apart((y + dy) * W + x + dx) <= 6
          if (flat) {
            visit(y * W + x)
            spread()
          }
        }
      }

      // The dish's outline is a blend of dish and grey, so the pixels next to the backdrop are
      // lightened by as much grey as is in them. Otherwise every dish gets a grey rim.
      const original = d.slice()
      for (let i = 0; i < W * H; i++) {
        let share = backdrop[i]
        if (!share) {
          const x = i % W
          let near = false
          for (let dy = -2; dy <= 2 && !near; dy++)
            for (let dx = -2; dx <= 2 && !near; dx++) if (x + dx >= 0 && x + dx < W && backdrop[i + dy * W + dx]) near = true
          if (near) share = Math.max(0, 1 - Math.max(...[0, 1, 2].map((c) => Math.abs(original[i * 4 + c] - grey))) / 60)
        }
        for (let c = 0; c < 3; c++) d[i * 4 + c] = backdrop[i] ? 255 : Math.min(255, original[i * 4 + c] + share * (255 - grey))
      }
      ctx.putImageData(picture, 0, 0)

      const small = Object.assign(document.createElement('canvas'), { width: size, height: size })
      const to = small.getContext('2d')
      to.imageSmoothingQuality = 'high'
      to.drawImage(canvas, 0, 0, size, size)
      return small.toDataURL('image/jpeg', 0.86).split(',')[1]
    },
    { painting, size: SIZE },
  )
  writeFileSync(new URL(`home-strip/${file}`, DESIGN), Buffer.from(jpeg, 'base64'))
}
await browser.close()
