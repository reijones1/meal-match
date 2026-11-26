// The lobby map: what each person's browser is sent, the privacy line, and "Location off".
// The Google map itself is not loaded (blocked in helpers.mjs), so this costs no Google calls.
// Run with:  E2E_DEV_DB=yes npm run test:e2e   (needs the lobby map migration applied on dev)
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createGroup, joinGroup, launch, newPerson, requireDevDatabase } from './helpers.mjs'

const decimals = (n) => (String(n).split('.')[1] ?? '').length
const FUNCTION = 'get_group_member_locations'

let browser
before(async () => {
  requireDevDatabase()
  browser = await launch()
})
after(async () => {
  await browser?.close()
})

async function withPeople(fn) {
  const opened = []
  try {
    await fn(opened)
  } finally {
    await Promise.all(opened.map((p) => p.context().close()))
  }
}

// The next answer from the lobby-locations function that includes everyone.
const everyoneResponse = (page, count) =>
  page.waitForResponse(
    async (r) => r.url().includes(FUNCTION) && r.ok() && (await r.json()).length === count,
    { timeout: 45_000 },
  )

describe('lobby map', () => {
  test('everyone sees the privacy line; the host gets ~100 m points, a guest gets ~1 km points', () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      opened.push(host)
      const code = await createGroup(host, 'Alex')
      const guest = await newPerson(browser)
      opened.push(guest)
      const hostSees = everyoneResponse(host, 2)
      const guestSees = everyoneResponse(guest, 2)
      await joinGroup(guest, 'Sam', code)
      await guest.locator('.member-list').waitFor()

      for (const page of [host, guest]) {
        await page.getByText('Everyone in this group can see roughly where you are.').waitFor()
      }

      const forHost = await (await hostSees).json()
      const forGuest = await (await guestSees).json()
      assert.equal(forHost.length, 2)
      assert.equal(forGuest.length, 2)
      // The test location is 51.508, -0.128. The host's points keep 3 decimals; the guest's are on a 2-decimal grid.
      for (const row of forHost) assert.deepEqual([row.lat, row.lng], [51.508, -0.128])
      for (const row of forGuest) {
        assert.ok(decimals(row.lat) <= 2 && decimals(row.lng) <= 2, `guest was sent a precise point: ${row.lat}, ${row.lng}`)
        assert.deepEqual([row.lat, row.lng], [51.51, -0.13])
      }

      // Nobody who shared their location is marked "Location off".
      await host.waitForTimeout(1000)
      assert.equal(await host.getByText('Location off').count(), 0)
      assert.equal(await guest.getByText('Location off').count(), 0)
    }))

  test('someone who refuses location shows as "Location off" to everyone', () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      opened.push(host)
      const code = await createGroup(host, 'Alex')
      const guest = await newPerson(browser)
      opened.push(guest)
      await joinGroup(guest, 'Sam', code)
      const shy = await newPerson(browser, { shareLocation: false })
      opened.push(shy)
      await joinGroup(shy, 'Dana', code)
      await shy.locator('.member-list').waitFor()

      for (const page of [host, guest, shy]) {
        const row = page.locator('.member-list li', { hasText: 'Dana' })
        await row.getByText('Location off').waitFor({ timeout: 45_000 })
        assert.equal(await page.locator('.member-list li', { hasText: 'Alex' }).getByText('Location off').count(), 0)
        assert.equal(await page.locator('.member-list li', { hasText: 'Sam' }).getByText('Location off').count(), 0)
      }
    }))
})
