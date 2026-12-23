// Shared helpers for the end-to-end tests. They drive the real app in real browsers against
// whichever Supabase project .env.local points at, so that MUST be the dev project.
import { chromium, webkit } from 'playwright'

export const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173'
// A generic public spot (Trafalgar Square, London), never anyone's real location.
const LOCATION = { latitude: 51.508, longitude: -0.128 }
const VIEWPORT = { width: 390, height: 844 }

// Every test creates real groups, members and swipes. Refuse to run unless the person running
// it has confirmed the app is pointed at the dev database.
export function requireDevDatabase() {
  if (process.env.E2E_DEV_DB !== 'yes') {
    throw new Error('Set E2E_DEV_DB=yes to confirm .env.local points at the DEV Supabase project, then run again.')
  }
}

// Google is blocked in every test: nothing here checks the drawn map or real restaurants, and the
// calls are billed (or use up the daily quota). The app has to cope without it: the lobby falls
// back to the member list, and step 2 of a round is built without the "enough places nearby" filter.
// The addresses are blocked for the whole browser, not by intercepting requests, because that loses
// the last message a page sends as it closes, which is how the group finds out that someone has gone.
const BLOCKED_HOSTS = ['maps.googleapis.com', 'places.googleapis.com']
const launchChrome = () =>
  chromium.launch({ args: [`--host-resolver-rules=${BLOCKED_HOSTS.map((host) => `MAP ${host} ~NOTFOUND`).join(', ')}`] })
// Safari can't block single addresses, so everything the app needs is allowed and the rest is sent to a
// proxy that isn't there.
const ALLOWED_HOSTS = ['localhost', '127.0.0.1', '.supabase.co', 'fonts.googleapis.com', 'fonts.gstatic.com']
const launchSafari = () => webkit.launch({ proxy: { server: 'http://127.0.0.1:9', bypass: ALLOWED_HOSTS.join(',') } })
// E2E_BROWSER=safari runs the tests in Safari's engine, the one iPhones use. It needs
// `npx playwright install webkit` once.
export const launch = process.env.E2E_BROWSER === 'safari' ? launchSafari : launchChrome

// Gemini costs money too, so its server is never asked: every place in a vote goes without a description, unless a
// test sets window.describePlace to a function of the place's id. Replaced in the page rather than intercepted, as above.
function pretendNoDescriptions() {
  const real = window.fetch
  window.fetch = async (url, options) => {
    if (!String(url?.url ?? url).includes('/functions/v1/describe-place')) return real(url, options)
    const { placeId } = JSON.parse(options.body)
    return window.describePlace ? window.describePlace(placeId) : Response.json({ unavailable: 'limit' })
  }
}

// One browser context per person, because each context gets its own anonymous Supabase identity.
// `shareLocation: false` simulates someone who refuses the location prompt. `openAt` is the address
// they arrive at, such as an invite link; otherwise it's the start page.
export async function newPerson(browser, { shareLocation = true, openAt = `${BASE_URL}/` } = {}) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    isMobile: true,
    hasTouch: true,
    ...(shareLocation ? { geolocation: LOCATION, permissions: ['geolocation'] } : {}),
    colorScheme: 'light',
  })
  await context.addInitScript(pretendNoDescriptions)
  const page = await context.newPage()
  page.on('console', (m) => m.type() === 'error' && console.error('  page error:', m.text()))
  await openAddress(page, openAt)
  return page
}

// Opens one of the app's addresses in the design the tests use.
export async function openAddress(page, address) {
  const url = new URL(address)
  url.searchParams.set('design', process.env.E2E_DESIGN ?? 'meal-match')
  await page.goto(url.href)
  await hideDesignSwitcher(page)
}

const hideDesignSwitcher = (page) => page.addStyleTag({ content: '.lab-toggle,.lab-panel{display:none!important}' })

// What pressing the browser's refresh button does.
export async function refresh(page) {
  await page.reload()
  await hideDesignSwitcher(page)
}

export async function createGroup(page, name) {
  await page.getByRole('button', { name: 'Start a group' }).click()
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Your name').press('Enter')
  const code = (await page.locator('.room-code-display').textContent()).trim()
  return code
}

export async function joinGroup(page, name, code) {
  await page.getByRole('button', { name: 'Have a code? Join a group' }).click()
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Join code').fill(code)
  await page.getByLabel('Join code').press('Enter')
}

// Hosts a group with the given guests, ready in the lobby. Returns { host, guests, code }.
export async function lobbyOf(browser, hostName, guestNames) {
  const host = await newPerson(browser)
  const code = await createGroup(host, hostName)
  const guests = []
  for (const name of guestNames) {
    const guest = await newPerson(browser)
    await joinGroup(guest, name, code)
    await guest.locator('.member-list').waitFor()
    guests.push(guest)
  }
  await host.locator('.member-list li').nth(guestNames.length).waitFor()
  return { host, guests, code }
}

export async function startSwiping(host, everyone) {
  await host.getByRole('button', { name: 'Start swiping' }).click()
  await Promise.all(everyone.map((p) => p.locator('.card-stack .card').first().waitFor({ timeout: 30_000 })))
}

// Step 1 of every group round is the six moods. The tests like this one mood, which keeps exactly
// that mood, so step 2 is always the same nine cuisines (everything tagged Noodles & rice) and the
// tests can rely on Thai and Japanese being in it.
export const MOOD = 'Noodles & rice'

// Everyone swipes step 1 (liking `likes`), then waits until step 2's deck is on screen.
export async function swipeStepOne(everyone, likes = [MOOD]) {
  await Promise.all(everyone.map((p) => swipeAll(p, likes)))
  await Promise.all(everyone.map((p) => p.getByText('Step 2 of 2').waitFor({ timeout: 60_000 })))
  await Promise.all(everyone.map((p) => p.locator('.card-stack .card').first().waitFor({ timeout: 30_000 })))
}

// Swipes through the whole deck. Decks are the same set of cuisines but shuffled per person, so
// each person says Yes by cuisine name, never by position.
export async function swipeAll(page, likes) {
  const wanted = new Set(likes)
  for (;;) {
    const card = page.locator('.card-stack > .card:not(.card-peek)')
    if (!(await card.count())) return
    const name = await card.locator('h2').textContent()
    await page.getByRole('button', { name: wanted.has(name) ? 'Yes' : 'Pass', exact: true }).click()
    await page.waitForFunction(
      (previous) => document.querySelector('.card-stack > .card:not(.card-peek) h2')?.textContent !== previous,
      name,
    )
  }
}

// Like swipeAll, but each card can also get "Craving" or "Not tonight". Anything not listed is a Pass.
export async function swipeWith(page, { yes = [], craving = [], notTonight = [] }) {
  const buttonFor = (name) =>
    craving.includes(name) ? 'Craving' : notTonight.includes(name) ? 'Not tonight' : yes.includes(name) ? 'Yes' : 'Pass'
  for (;;) {
    const card = page.locator('.card-stack > .card:not(.card-peek)')
    if (!(await card.count())) return
    const name = await card.locator('h2').textContent()
    await page.getByRole('button', { name: buttonFor(name), exact: true }).click()
    await page.waitForFunction(
      (previous) => document.querySelector('.card-stack > .card:not(.card-peek) h2')?.textContent !== previous,
      name,
    )
  }
}

export const headline = (page, text) => page.getByRole('heading', { name: text })

// Someone closes their tab, and the app gets its last message out. It leaves the page first, because
// closing it straight away now and then stops the page before it can say anything (about 1 time in 20 in
// Safari's engine). vanish() is for that.
export async function closeTab(page) {
  await page.goto('about:blank')
  await page.close()
}

// Someone's phone dies: nothing it sends arrives any more, not even that last message.
export async function vanish(page) {
  await page.evaluate(() => {
    window.fetch = () => new Promise(() => {})
  })
  await page.close()
}

// Someone's phone is locked: the app is still open, but hidden. unlock() is looking at it again.
export const lock = (page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
export const unlock = (page) =>
  page.evaluate(() => {
    delete document.visibilityState // back to the browser's own answer
    document.dispatchEvent(new Event('visibilitychange'))
  })
