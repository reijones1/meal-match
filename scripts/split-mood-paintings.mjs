// Splits each mood painting into two pictures, so the food can move on its own when you swipe:
//   <id>-bg.webp    the painting with the food painted out (soft fill from the cream around it)
//   <id>-food.webp  just the food, on a transparent background, cropped to its edges
// plus moods.json, saying where the food sits (as fractions of the painting).
// Run with: node scripts/split-mood-paintings.mjs
// It runs offline, in the Chromium that Playwright already installs; it calls no website or API.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, basename } from 'node:path'

const SRC = 'src/designs/meal-match/moods'
const OUT = 'src/designs/delivery-painted/moods'
const files = readdirSync(SRC).filter((f) => f.endsWith('.jpg'))

const browser = await chromium.launch()
const page = await browser.newPage()
await page.setContent('<canvas id="c"></canvas>')

// Everything below runs inside the page, where canvas is available.
await page.exposeFunction('noop', () => {})
const results = {}
for (const f of files) {
  const id = basename(f, '.jpg')
  const b64 = readFileSync(join(SRC, f)).toString('base64')
  const out = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/jpeg;base64,${b64}`
    await img.decode()
    const W = img.naturalWidth, H = img.naturalHeight
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H
    const cx = cv.getContext('2d', { willReadFrequently: true })
    cx.drawImage(img, 0, 0)
    const src = cx.getImageData(0, 0, W, H)
    const d = src.data
    const N = W * H

    // 1. Which pixels are food: darker or more colourful than the cream paper, in the middle band.
    let m = new Uint8Array(N)
    for (let y = Math.round(H * 0.25); y < Math.round(H * 0.78); y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x, p = i * 4
        const r = d[p], g = d[p + 1], b = d[p + 2]
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
        const lum = 0.299 * r + 0.587 * g + 0.114 * b
        const sat = mx ? (mx - mn) / mx : 0
        if (lum < 190 || sat > 0.3) m[i] = 1
      }
    }
    // helpers: square max/min filters (separable), flood fill, components, box blur
    const filt = (a, r, isMax) => {
      const t = new Uint8Array(N), o = new Uint8Array(N)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let v = isMax ? 0 : 1
        for (let k = -r; k <= r; k++) { const xx = x + k; const a1 = xx < 0 || xx >= W ? (isMax ? 0 : 1) : a[y * W + xx]; if (isMax ? a1 : !a1) { v = isMax ? 1 : 0; break } }
        t[y * W + x] = v
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let v = isMax ? 0 : 1
        for (let k = -r; k <= r; k++) { const yy = y + k; const a1 = yy < 0 || yy >= H ? (isMax ? 0 : 1) : t[yy * W + x]; if (isMax ? a1 : !a1) { v = isMax ? 1 : 0; break } }
        o[y * W + x] = v
      }
      return o
    }
    const dilate = (a, r) => filt(a, r, true)
    const erode = (a, r) => filt(a, r, false)
    // close gaps, then fill any hole the food completely surrounds (pale highlights, rice)
    m = erode(dilate(m, 8), 8)
    const outside = new Uint8Array(N); const stack = []
    for (let x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x) }
    for (let y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1) }
    while (stack.length) {
      const i = stack.pop()
      if (outside[i] || m[i]) continue
      outside[i] = 1
      const x = i % W, y = (i / W) | 0
      if (x > 0) stack.push(i - 1); if (x < W - 1) stack.push(i + 1)
      if (y > 0) stack.push(i - W); if (y < H - 1) stack.push(i + W)
    }
    for (let i = 0; i < N; i++) if (!outside[i]) m[i] = 1
    // Keep the biggest piece (the dish) and anything close to it (a garnish, a shadow); drop the rest.
    const label = new Int32Array(N); const comps = []
    for (let s = 0; s < N; s++) {
      if (!m[s] || label[s]) continue
      const id = comps.length + 1, comp = [s]; label[s] = id; let head = 0
      let cx0 = W, cy0 = H, cx1 = 0, cy1 = 0
      while (head < comp.length) {
        const i = comp[head++]; const x = i % W, y = (i / W) | 0
        if (x < cx0) cx0 = x; if (x > cx1) cx1 = x; if (y < cy0) cy0 = y; if (y > cy1) cy1 = y
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
          if (j >= 0 && m[j] && !label[j]) { label[j] = id; comp.push(j) }
        }
      }
      comps.push({ id, n: comp.length, cx0, cy0, cx1, cy1 })
    }
    const big = comps.reduce((a, c) => (c.n > a.n ? c : a), comps[0])
    const near = 15
    const okIds = new Set(comps.filter((c) => c.n >= 500 && c.cx1 >= big.cx0 - near && c.cx0 <= big.cx1 + near && c.cy1 >= big.cy0 - near && c.cy0 <= big.cy1 + near).map((c) => c.id))
    const keep = new Uint8Array(N)
    for (let i = 0; i < N; i++) if (m[i] && okIds.has(label[i])) keep[i] = 1
    m = keep

    // 2. Soft alpha for the cut-out (shrink a pixel so no cream rim comes with it, then feather).
    const blur = (a, r, passes) => {
      let cur = Float32Array.from(a)
      for (let p = 0; p < passes; p++) {
        const t = new Float32Array(N), o = new Float32Array(N)
        for (let y = 0; y < H; y++) { let s = 0; const row = y * W
          for (let x = -r; x <= r; x++) s += cur[row + Math.min(W - 1, Math.max(0, x))]
          for (let x = 0; x < W; x++) { t[row + x] = s / (2 * r + 1); s += cur[row + Math.min(W - 1, x + r + 1)] - cur[row + Math.max(0, x - r)] } }
        for (let x = 0; x < W; x++) { let s = 0
          for (let y = -r; y <= r; y++) s += t[Math.min(H - 1, Math.max(0, y)) * W + x]
          for (let y = 0; y < H; y++) { o[y * W + x] = s / (2 * r + 1); s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x] } }
        cur = o
      }
      return cur
    }
    const alpha = blur(erode(m, 1), 1, 2)
    // bounding box of the food
    let x0 = W, y0 = H, x1 = 0, y1 = 0
    for (let i = 0; i < N; i++) if (alpha[i] > 0.02) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    const pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad)
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1
    const food = new ImageData(bw, bh)
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const i = (y + y0) * W + (x + x0), p = i * 4, q = (y * bw + x) * 4
      food.data[q] = d[p]; food.data[q + 1] = d[p + 1]; food.data[q + 2] = d[p + 2]; food.data[q + 3] = Math.round(alpha[i] * 255)
    }
    const fc = document.createElement('canvas'); fc.width = bw; fc.height = bh
    fc.getContext('2d').putImageData(food, 0, 0)

    // 3. The painting without the food: fill the gap softly from the cream around it.
    const hole = dilate(m, 10)
    const S = 4, w = Math.ceil(W / S), h = Math.ceil(H / S)
    const lr = new Float32Array(w * h * 3), known = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let c = 0, r = 0, g = 0, b = 0
      for (let yy = y * S; yy < Math.min(H, y * S + S); yy++) for (let xx = x * S; xx < Math.min(W, x * S + S); xx++) {
        const i = yy * W + xx; if (hole[i]) continue
        c++; r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]
      }
      const k = y * w + x
      if (c >= S * S / 2) { known[k] = 1; lr[k * 3] = r / c; lr[k * 3 + 1] = g / c; lr[k * 3 + 2] = b / c }
      else { lr[k * 3] = 238; lr[k * 3 + 1] = 230; lr[k * 3 + 2] = 214 }
    }
    for (let it = 0; it < 900; it++) {
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const k = y * w + x; if (known[k]) continue
        for (let c = 0; c < 3; c++) lr[k * 3 + c] = (lr[(k - 1) * 3 + c] + lr[(k + 1) * 3 + c] + lr[(k - w) * 3 + c] + lr[(k + w) * 3 + c]) / 4
      }
    }
    const lc = document.createElement('canvas'); lc.width = w; lc.height = h
    const li = new ImageData(w, h)
    for (let k = 0; k < w * h; k++) { li.data[k * 4] = lr[k * 3]; li.data[k * 4 + 1] = lr[k * 3 + 1]; li.data[k * 4 + 2] = lr[k * 3 + 2]; li.data[k * 4 + 3] = 255 }
    lc.getContext('2d').putImageData(li, 0, 0)
    const fill = document.createElement('canvas'); fill.width = W; fill.height = H
    const fx = fill.getContext('2d'); fx.imageSmoothingQuality = 'high'; fx.drawImage(lc, 0, 0, W, H)
    const fd = fx.getImageData(0, 0, W, H).data
    const ha = blur(hole, 5, 2)
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5
    const bg = new ImageData(W, H)
    for (let i = 0; i < N; i++) {
      const a = Math.min(1, ha[i] * 1.6), p = i * 4, n = rnd() * 5
      for (let c = 0; c < 3; c++) bg.data[p + c] = Math.max(0, Math.min(255, d[p + c] * (1 - a) + (fd[p + c] + n) * a))
      bg.data[p + 3] = 255
    }
    const bc = document.createElement('canvas'); bc.width = W; bc.height = H
    bc.getContext('2d').putImageData(bg, 0, 0)
    return {
      food: fc.toDataURL('image/webp', 0.9), bg: bc.toDataURL('image/webp', 0.88),
      box: { x: x0 / W, y: y0 / H, w: bw / W, h: bh / H },
    }
  }, b64)
  writeFileSync(join(OUT, `${id}-food.webp`), Buffer.from(out.food.split(',')[1], 'base64'))
  writeFileSync(join(OUT, `${id}-bg.webp`), Buffer.from(out.bg.split(',')[1], 'base64'))
  results[id] = out.box
  console.log(id, JSON.stringify(out.box))
}
writeFileSync(join(OUT, 'moods.json'), JSON.stringify(results, null, 2) + '\n')
await browser.close()
