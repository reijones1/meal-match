// Core group flow: create, join, swipe (moods, then cuisines), draw, sudden death (rematch), tiebreak,
// "Just pick for us" and the result. Run with:  npm run test:e2e   (see CLAUDE.md)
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

  test('a draw offers the host a rematch; guests just wait', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all([swipeAll(host, [A]), swipeAll(guests[0], [B])])
      for (const p of everyone) await headline(p, "It's a draw.").waitFor(RESULT)
      await host.getByRole('button', { name: 'Start a rematch round' }).waitFor()
      assert.equal(await guests[0].getByRole('button', { name: 'Start a rematch round' }).count(), 0)
      await guests[0].getByText(/Waiting for the host/).waitFor()
    }))

  test('sudden death: the rematch has only the tied cuisines, and a clear winner there ends it', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all([swipeAll(host, [A]), swipeAll(guests[0], [B])])
      for (const p of everyone) await headline(p, "It's a draw.").waitFor(RESULT)

      await host.getByRole('button', { name: 'Start a rematch round' }).click()
      await Promise.all(everyone.map((p) => p.locator('.card-stack .card').first().waitFor({ timeout: 30_000 })))
      // The rematch deck is just the two tied cuisines.
      const seen = []
      for (const p of everyone) {
        const names = new Set()
        for (let i = 0; i < 2; i++) {
          const card = p.locator('.card-stack > .card:not(.card-peek)')
          const name = await card.locator('h2').textContent()
          names.add(name)
          await p.getByRole('button', { name: name === A ? 'Yes' : 'Pass', exact: true }).click()
          await p.waitForFunction((prev) => document.querySelector('.card-stack > .card:not(.card-peek) h2')?.textContent !== prev, name)
        }
        seen.push([...names].sort())
      }
      for (const names of seen) assert.deepEqual(names, [A, B].sort())
      // Everyone liked the same one in the rematch, so it wins.
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  test('tied again in the rematch: host gets the tiebreak and "Just pick for us" decides for everyone', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all([swipeAll(host, [A]), swipeAll(guests[0], [B])])
      for (const p of everyone) await headline(p, "It's a draw.").waitFor(RESULT)

      await host.getByRole('button', { name: 'Start a rematch round' }).click()
      await Promise.all(everyone.map((p) => p.locator('.card-stack .card').first().waitFor({ timeout: 30_000 })))
      await Promise.all([swipeAll(host, [A]), swipeAll(guests[0], [B])])

      for (const p of everyone) await headline(p, "It's a tie.").waitFor(RESULT)
      await guests[0].getByText(/Waiting for the host/).waitFor()
      assert.equal(await guests[0].getByRole('button', { name: 'Just pick for us' }).count(), 0)

      await host.getByRole('button', { name: 'Just pick for us' }).click()
      const winners = []
      for (const p of everyone) {
        const h = headline(p, /it is\.$/)
        await h.waitFor(RESULT)
        winners.push((await h.textContent()).replace(' it is.', ''))
      }
      assert.ok([A, B].includes(winners[0]), `winner should be one of the tied cuisines, got ${winners[0]}`)
      assert.equal(winners[0], winners[1], 'host and guest must see the same winner')
    }))

  test('skipping the rematch goes straight to the tiebreak; the host picks one', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all([swipeAll(host, [A]), swipeAll(guests[0], [B])])
      for (const p of everyone) await headline(p, "It's a draw.").waitFor(RESULT)

      await host.getByRole('button', { name: 'Skip and decide now' }).click()
      for (const p of everyone) await headline(p, "It's a tie.").waitFor(RESULT)
      await host.getByRole('button', { name: B, exact: true }).click()
      for (const p of everyone) await headline(p, `${B} it is.`).waitFor(RESULT)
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
