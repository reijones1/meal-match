// Captures the screenshots used on the "How it works" page.
//
//   1. Point .env.local at the DEV Supabase project and run `npm run dev`.
//   2. In another terminal: npm run capture-help
//      Options: npm run capture-help -- <url> <design id>  (defaults: http://localhost:5173 meal-match)
//
// The steps below use meal-match's wording (Start a group, Join code, Pass/Yes), so it works for
// meal-match and its token-only variants. A design with different labels needs its own copy.
//
// It plays one real group round with three made-up people (Alex hosts, Sam and Jordan join)
// in separate browser profiles, at a fixed public location, then saves compressed WebP files
// to src/assets/help/, plus shots.json with each image's size and highlight positions (worked
// out from the real buttons, so they follow any layout change). Restaurant photos are hidden,
// as they can show real people. It makes a few real Google Maps requests, so it costs a little.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const BASE_URL = process.argv[2] ?? 'http://localhost:5173'
const DESIGN = process.argv[3] ?? 'meal-match'
const OUT_DIR = new URL(`../src/designs/${DESIGN}/help/`, import.meta.url)
// A generic public spot (Trafalgar Square, London), never anyone's real location.
const LOCATION = { latitude: 51.508, longitude: -0.128 }
// Step 1 (six moods): everyone likes this mood, so step 2 is its nine cuisines, which include the winner.
const MOOD = 'Noodles & rice'
const WINNER = 'Thai'
const VIEWPORT = { width: 390, height: 844 }
const OUTPUT_WIDTH = 720
const WEBP_QUALITY = 0.8

const browser = await chromium.launch()
const MANIFEST_URL = new URL('shots.json', OUT_DIR)
// Updated after every image, so a run that stops partway (e.g. a Google quota error) still
// leaves each image matching its size and highlight positions.
const manifest = JSON.parse(await readFile(MANIFEST_URL, 'utf8').catch(() => '{}'))

async function newPerson() {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    geolocation: LOCATION,
    permissions: ['geolocation'],
    colorScheme: 'light',
  })
  const page = await context.newPage()
  // Surfaces app errors (e.g. a Google quota error) if a step times out.
  page.on('console', (message) => {
    if (message.type() === 'error') console.error('  page error:', message.text())
  })
  await page.goto(`${BASE_URL}/?design=${DESIGN}`)
  // The design lab's switcher isn't part of the app.
  await page.addStyleTag({ content: '.lab-toggle,.lab-panel{display:none!important}' })
  return page
}

// Chromium can't save WebP screenshots directly, so the PNG is re-encoded on a canvas.
const encoder = await (await browser.newContext()).newPage()
async function save(name, png) {
  const dataUrl = await encoder.evaluate(
    async ({ src, width, quality }) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = Math.round((img.height * width) / img.width)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/webp', quality)
    },
    { src: `data:image/png;base64,${png.toString('base64')}`, width: OUTPUT_WIDTH, quality: WEBP_QUALITY },
  )
  const bytes = Buffer.from(dataUrl.split(',')[1], 'base64')
  await writeFile(new URL(`${name}.webp`, OUT_DIR), bytes)
  console.log(`${name}.webp  ${Math.round(bytes.length / 1024)} KB`)
}

const percent = (value, total) => Math.round((value / total) * 1000) / 10

const MARK_PAD = 6

// The box to highlight: the element itself, or for `contents(locator)` just what's inside it,
// which is tighter for a heading or a row of buttons that spans the full width.
const contents = (locator) => ({ locator, textOnly: true })
async function boxOf(item) {
  if (!item.textOnly) return item.boundingBox()
  return item.locator.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const { x, y, width, height } = range.getBoundingClientRect()
    return { x, y, width, height }
  })
}

// Captures the top `height` CSS pixels of the screen (grown to fit every highlight, so a tiny
// height means "just down to the highlight"), and records each highlight in percent of the image.
async function shot(page, name, { height = VIEWPORT.height, highlight = [] } = {}) {
  await page.addStyleTag({ content: '.restaurant-photo img { visibility: hidden; }' })
  const boxes = []
  for (const item of highlight) boxes.push(await boxOf(item))
  const lowest = Math.max(0, ...boxes.map((b) => b.y + b.height + MARK_PAD + 6))
  height = Math.min(VIEWPORT.height, Math.max(height, Math.ceil(lowest)))
  const marks = boxes.map((box) => ({
    x: percent(box.x + box.width / 2, VIEWPORT.width),
    y: percent(box.y + box.height / 2, height),
    w: percent(box.width + MARK_PAD * 2, VIEWPORT.width),
    h: percent(box.height + MARK_PAD * 2, height),
  }))
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: VIEWPORT.width, height } })
  await save(name, png)
  manifest[name] = { width: OUTPUT_WIDTH, height: Math.round((height * OUTPUT_WIDTH) / VIEWPORT.width), marks }
  await writeFile(MANIFEST_URL, `${JSON.stringify(manifest, null, 2)}\n`)
}

async function joinAs(page, name, code) {
  await page.getByRole('button', { name: 'Have a code? Join a group' }).click()
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Join code').fill(code)
}

async function swipeAll(page, yes) {
  for (;;) {
    const card = page.locator('.card-stack > .card:not(.card-peek)')
    if (!(await card.count())) return
    const name = await card.locator('h2').textContent()
    await page.getByRole('button', { name: name === yes ? 'Yes' : 'Pass', exact: true }).click()
    await page.waitForFunction(
      (previous) => document.querySelector('.card-stack > .card:not(.card-peek) h2')?.textContent !== previous,
      name,
    )
  }
}

await mkdir(OUT_DIR, { recursive: true })

// Solo
const solo = await newPerson()
await solo.getByRole('button', { name: 'Play solo' }).click()
await shot(solo, 'solo', {
  highlight: [solo.getByRole('button', { name: 'Session settings' }), solo.getByRole('button', { name: 'Start swiping' })],
})
await solo.close()

// Home, create, lobby
const alex = await newPerson()
await shot(alex, 'home', {
  highlight: [
    alex.getByRole('button', { name: 'Start a group' }),
    alex.getByRole('button', { name: 'Have a code? Join a group' }),
  ],
})
await alex.getByRole('button', { name: 'Start a group' }).click()
await alex.getByLabel('Your name').fill('Alex')
await alex.getByLabel('Your name').press('Enter')
const code = (await alex.locator('.room-code-display').textContent()).trim()

const sam = await newPerson()
await joinAs(sam, 'Sam', code)
await sam.evaluate(() => document.activeElement.blur()) // no focus ring competing with the highlight
await shot(sam, 'join', { height: 490, highlight: [sam.getByLabel('Join code')] })
await sam.getByLabel('Join code').press('Enter')
await sam.locator('.member-list').waitFor()

const jordan = await newPerson()
await joinAs(jordan, 'Jordan', code)
await jordan.getByLabel('Join code').press('Enter')
await jordan.locator('.member-list').waitFor()

await alex.getByRole('button', { name: 'Refresh' }).click()
await alex.locator('.member-list li').nth(2).waitFor()
await shot(alex, 'lobby', {
  highlight: [
    alex.locator('.room-code-display'),
    alex.getByRole('button', { name: 'Session settings' }),
    alex.getByRole('button', { name: 'Start swiping' }),
  ],
})

await alex.getByRole('button', { name: 'Session settings' }).click()
await alex.getByRole('dialog').waitFor()
await shot(alex, 'settings', {
  highlight: [
    contents(alex.getByRole('group', { name: 'Cards' })),
    contents(alex.getByRole('group', { name: 'Deck size' })),
  ],
})
await alex.keyboard.press('Escape')

// Swiping
await alex.getByRole('button', { name: 'Start swiping' }).click()
const people = [alex, sam, jordan]
await Promise.all(people.map((p) => p.locator('.card-stack .card').first().waitFor()))
await shot(alex, 'swipe', {
  highlight: [alex.getByRole('button', { name: 'Pass', exact: true }), alex.getByRole('button', { name: 'Yes', exact: true })],
})
await Promise.all(people.map((p) => swipeAll(p, MOOD)))
await Promise.all(people.map((p) => p.getByText('Step 2 of 2').waitFor({ timeout: 60_000 })))
await Promise.all(people.map((p) => p.locator('.card-stack .card').first().waitFor()))
await Promise.all(people.map((p) => swipeAll(p, WINNER)))

// Results and restaurants (the host's screen runs the search)
await alex.locator('.restaurant-list li').first().waitFor({ timeout: 60_000 })
await alex.waitForTimeout(2500) // let the map tiles and pins finish drawing
await alex.evaluate(() => window.scrollTo(0, 0))
await shot(alex, 'results', { height: 1, highlight: [alex.locator('.result-headline')] })
await alex.evaluate(() => document.querySelector('.results-tabbar').scrollIntoView({ block: 'start' }))
await shot(alex, 'restaurants', {
  highlight: [
    contents(alex.getByRole('group', { name: 'Travel mode' })),
    alex.locator('.restaurant-list li').first().locator('.restaurant-meta'),
  ],
})

// Leaving tidies the dev database: the group is deleted once everyone's gone.
for (const p of [jordan, sam, alex]) await p.close()

await browser.close()
