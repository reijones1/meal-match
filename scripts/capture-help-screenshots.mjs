// Captures the pictures used on the "How it works" page of the live design (delivery-painted).
//
//   1. Point .env.local at the DEV Supabase project and run `npm run dev`.
//   2. In another terminal: npm run capture-help
//      Option: npm run capture-help -- <url>  (default: http://localhost:5173)
//
// Run it again whenever a screen on that page changes. The steps below use delivery-painted's
// wording, so a design with different labels needs its own copy.
//
// It plays one real group round with three made-up people (Alex hosts, Sam and Jordan join)
// in separate browser profiles, at fixed public places, then saves compressed WebP files to
// src/designs/delivery-painted/help/, plus shots.json with each image's size and highlight
// positions (worked out from the real buttons, so they follow any layout change). Google is
// blocked and replaced by scripts/pretend-google.mjs, so the map and restaurants are made up
// and it costs nothing.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { pretendGoogle } from './pretend-google.mjs'

const BASE_URL = process.argv[2] ?? 'http://localhost:5173'
const DESIGN = 'delivery-painted'
const OUT_DIR = new URL(`../src/designs/${DESIGN}/help/`, import.meta.url)
// Public spots in central London, never anyone's real location.
const GREEN_PARK = { latitude: 51.5067, longitude: -0.1428 }
const CLERKENWELL_GREEN = { latitude: 51.5228, longitude: -0.1055 }
const WATERLOO = { latitude: 51.5032, longitude: -0.1123 }
// Step 1 (six moods): everyone likes this mood, so step 2 is its cuisines, which include the winner.
const MOOD = 'Noodles & rice'
const WINNER = 'Thai'
const VIEWPORT = { width: 390, height: 844 }
const OUTPUT_WIDTH = 720
const WEBP_QUALITY = 0.8

// Real Google is unreachable from these browsers, so nothing here can be billed.
const browser = await chromium.launch({
  args: ['--host-resolver-rules=MAP maps.googleapis.com ~NOTFOUND, MAP places.googleapis.com ~NOTFOUND'],
})
const MANIFEST_URL = new URL('shots.json', OUT_DIR)
// Updated after every image, so a run that stops partway still
// leaves each image matching its size and highlight positions.
const manifest = JSON.parse(await readFile(MANIFEST_URL, 'utf8').catch(() => '{}'))

async function newPerson(location) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    geolocation: location,
    permissions: ['geolocation'],
    colorScheme: 'light',
  })
  await context.addInitScript(pretendGoogle)
  const page = await context.newPage()
  // Surfaces app errors if a step times out.
  page.on('console', (message) => {
    const blocked = message.text().includes('ERR_NAME_NOT_RESOLVED') // Google, on purpose
    if (message.type() === 'error' && !blocked) console.error('  page error:', message.text())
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

// The card on top. Its name also tells us when the next one has arrived.
const cardName = (page) => page.locator('.float-card h2')

// Swipes the whole deck, saying yes to one card. `onCard` runs when that card is showing.
async function swipeAll(page, yes, onCard) {
  while (await cardName(page).count()) {
    const name = await cardName(page).textContent()
    if (name === yes) await onCard?.()
    await page.getByRole('button', { name: name === yes ? 'Yes please' : 'Pass', exact: true }).click()
    await page.waitForFunction((previous) => document.querySelector('.float-card h2')?.textContent !== previous, name)
  }
}

// Pictures loaded, and the colours and pins finished moving.
async function settle(page) {
  await page.waitForFunction(() => [...document.images].every((img) => img.complete || img.loading === 'lazy'))
  await page.waitForTimeout(1500)
}

const passAndYes = (page) => [
  page.getByRole('button', { name: 'Pass', exact: true }),
  page.getByRole('button', { name: 'Yes please', exact: true }),
]

await mkdir(OUT_DIR, { recursive: true })

// Create, join, lobby
const alex = await newPerson(GREEN_PARK)
await alex.getByRole('button', { name: 'Start a group' }).click()
await alex.getByLabel('Your name').fill('Alex')
await alex.getByLabel('Your name').press('Enter')
const code = (await alex.locator('.room-code-display').textContent()).trim()

const sam = await newPerson(CLERKENWELL_GREEN)
await joinAs(sam, 'Sam', code)
await sam.getByLabel('Join code').press('Enter')
await sam.locator('.member-list').waitFor()

const jordan = await newPerson(WATERLOO)
await joinAs(jordan, 'Jordan', code)
await jordan.getByLabel('Join code').press('Enter')
await jordan.locator('.member-list').waitFor()

await alex.locator('.member-list li').nth(2).waitFor()
await alex.locator('.member-pin').nth(2).waitFor()
await settle(alex)
await shot(alex, 'lobby', {
  highlight: [
    alex.getByRole('button', { name: 'Invite friends' }),
    alex.getByRole('button', { name: 'Start swiping' }),
  ],
})

// Swiping
await alex.getByRole('button', { name: 'Start swiping' }).click()
const people = [alex, sam, jordan]
await Promise.all(people.map((p) => cardName(p).waitFor()))
const photographMoods = () => settle(alex).then(() => shot(alex, 'moods', { highlight: passAndYes(alex) }))
await Promise.all(people.map((p) => swipeAll(p, MOOD, p === alex ? photographMoods : undefined)))
await Promise.all(people.map((p) => p.getByText('Most yeses wins.').waitFor({ timeout: 60_000 })))
await Promise.all(people.map((p) => swipeAll(p, WINNER)))

// Results: the vote on a restaurant (the host's screen runs the search)
await alex.getByRole('button', { name: /^Vote for / }).first().waitFor({ timeout: 60_000 })
await alex.evaluate(() => window.scrollTo(0, 0))
await settle(alex)
await shot(alex, 'results', { highlight: [contents(alex.locator('.result-headline'))] })

// Leaving tidies the dev database: the group is deleted once everyone's gone.
for (const p of [jordan, sam, alex]) await p.close()

await browser.close()
