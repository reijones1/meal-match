// Core group flow: create, join, swipe (moods, then cuisines), and the result (a winner, or nothing
// liked). Draws and their head-to-head vote are in head-to-head.test.mjs.
// Run with:  npm run test:e2e   (see CLAUDE.md)
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createGroup, headline, joinGroup, launch, lobbyOf, newPerson, requireDevDatabase, startSwiping, swipeAll, swipeStepOne } from './helpers.mjs'

// Step 2 is the nine cuisines tagged Noodles & rice (see swipeStepOne), so these two are always there.
const A = 'Thai'
const B = 'Japanese'
const RESULT = { timeout: 60_000 }

let browser
before(async () => {
  requireDevDatabase()
  browser = await launch()
})
after(async () => {
  await browser?.close()
})

// Closes every window a test opened, even when it failed.
async function withPeople(fn) {
  const opened = []
  try {
    await fn(opened)
  } finally {
    await Promise.all(opened.map((p) => p.context().close().catch(() => {})))
  }
}

describe('create and join', () => {
  test('wrong code is refused, right code puts everyone in the lobby', () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      opened.push(host)
      const code = await createGroup(host, 'Alex')
      assert.match(code, /\S/)
      await host.locator('.member-list .member-role', { hasText: 'host' }).waitFor()

      const sam = await newPerson(browser)
      opened.push(sam)
      await joinGroup(sam, 'Sam', 'ZZZZ')
      await sam.getByText(/No group found with that code/).waitFor()

      await sam.getByLabel('Join code').fill(code)
      await sam.getByLabel('Join code').press('Enter')
      await sam.locator('.member-list').waitFor()
      await host.locator('.member-list li').nth(1).waitFor()
      for (const page of [host, sam]) {
        await page.getByText('Alex').first().waitFor()
        await page.getByText('Sam').first().waitFor()
      }
    }))

  test('joining after swiping has started is refused', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      opened.push(host, ...guests)
      const code = (await host.locator('.room-code-display').textContent()).trim()
      await startSwiping(host, [host, ...guests])

      const late = await newPerson(browser)
      opened.push(late)
      await joinGroup(late, 'Late', code)
      await late.getByText(/This group already started/).waitFor()
    }))
})

describe('swiping and results', () => {
  test('one cuisine liked by one person wins straight away, with no draw', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all([swipeAll(host, [A]), swipeAll(guests[0], [])])
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  test('nobody likes anything: "Nothing got a yes."', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all(everyone.map((p) => swipeAll(p, [])))
      for (const p of everyone) await headline(p, 'Nothing got a yes.').waitFor(RESULT)
    }))

  test('three people: the most-liked cuisine wins without a draw', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam', 'Jordan'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all([swipeAll(host, [A, B]), swipeAll(guests[0], [A]), swipeAll(guests[1], [B, A])])
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))
})
