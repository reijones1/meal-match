// A draw is settled by a restaurant head-to-head: the tied cuisines side by side, one vote each.
// Google is blocked (helpers.mjs), so the cards say they couldn't load restaurants, but voting
// works. Run with:  E2E_DEV_DB=yes npm run test:e2e   (needs the restaurant tiebreak migration on dev)
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { headline, launch, lobbyOf, requireDevDatabase, startSwiping, swipeAll, swipeStepOne } from './helpers.mjs'

// Step 2 is the nine cuisines tagged Noodles & rice (see swipeStepOne), so these are always there.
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

async function withPeople(fn) {
  const opened = []
  try {
    await fn(opened)
  } finally {
    await Promise.all(opened.map((p) => p.context().close().catch(() => {})))
  }
}

// Plays a group to the draw screen. `likes` is what each person says yes to in step 2, host first.
async function playToDraw(opened, guestNames, likes) {
  const { host, guests } = await lobbyOf(browser, 'Alex', guestNames)
  const everyone = [host, ...guests]
  opened.push(...everyone)
  await startSwiping(host, everyone)
  await swipeStepOne(everyone)
  await Promise.all(everyone.map((p, i) => swipeAll(p, likes[i])))
  for (const p of everyone) await headline(p, "It's a draw.").waitFor(RESULT)
  return { host, guests, everyone }
}

const vote = (page, name) => page.getByRole('button', { name: `Vote for ${name}` }).click()
const cardNames = (page) => page.locator('.h2h-card').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')).sort())

describe('restaurant head-to-head', () => {
  test('a draw shows the tied cuisines side by side, with a vote count and no totals', () =>
    withPeople(async (opened) => {
      const { host, guests, everyone } = await playToDraw(opened, ['Sam'], [[A], [B]])
      for (const p of everyone) {
        assert.deepEqual(await cardNames(p), [B, A].sort())
        await p.getByText('0 of 2 have voted').waitFor()
        assert.equal(await p.getByRole('button', { name: 'Start a rematch round' }).count(), 0, 'the rematch round is gone')
      }
      await host.getByRole('button', { name: 'Skip and decide now' }).waitFor()
      assert.equal(await guests[0].getByRole('button', { name: 'Skip and decide now' }).count(), 0)

      // Votes show only as a count: after one vote, nobody sees who got it.
      await vote(host, A)
      await host.getByText(`You voted for ${A}. 1 of 2 have voted.`).waitFor()
      await guests[0].getByText('1 of 2 have voted').waitFor()
      const text = await guests[0].locator('.head-to-head').innerText()
      assert.doesNotMatch(text, /\b\d+ votes?\b/, 'no running totals')
      // A voter can't vote again.
      assert.equal(await host.getByRole('button', { name: `Vote for ${B}` }).isDisabled(), true)
    }))

  test('three people: the cuisine with most votes wins, with no tie screen', () =>
    withPeople(async (opened) => {
      // Thai: host and Jordan. Japanese: Sam and Jordan. Two each, so it is a draw.
      const { host, guests, everyone } = await playToDraw(opened, ['Sam', 'Jordan'], [[A], [B], [A, B]])
      await vote(host, A)
      await vote(guests[0], B)
      await vote(guests[1], A)
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  test('tied on votes: the existing "It\'s a tie." screen, and "Just pick for us" gives everyone the same winner', () =>
    withPeople(async (opened) => {
      const { host, guests, everyone } = await playToDraw(opened, ['Sam'], [[A], [B]])
      await vote(host, A)
      await vote(guests[0], B)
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

  test('tied on votes: the host can pick one', () =>
    withPeople(async (opened) => {
      const { host, guests, everyone } = await playToDraw(opened, ['Sam'], [[A], [B]])
      await vote(host, B)
      await vote(guests[0], A)
      for (const p of everyone) await headline(p, "It's a tie.").waitFor(RESULT)
      await host.getByRole('button', { name: B, exact: true }).click()
      for (const p of everyone) await headline(p, `${B} it is.`).waitFor(RESULT)
    }))

  test('"Skip and decide now" goes straight to the host picking', () =>
    withPeople(async (opened) => {
      const { host, everyone } = await playToDraw(opened, ['Sam'], [[A], [B]])
      await host.getByRole('button', { name: 'Skip and decide now' }).click()
      for (const p of everyone) await headline(p, "It's a tie.").waitFor(RESULT)
      await host.getByRole('button', { name: B, exact: true }).click()
      for (const p of everyone) await headline(p, `${B} it is.`).waitFor(RESULT)
    }))

  test('someone leaving mid-vote does not leave the others waiting', () =>
    withPeople(async (opened) => {
      const { host, guests } = await playToDraw(opened, ['Sam', 'Jordan'], [[A], [B], [A, B]])
      await vote(host, A)
      await vote(guests[0], A)
      await host.getByText(/2 of 3 have voted/).waitFor()
      // Jordan leaves without voting. The app removes someone when their tab fires `pagehide`. The test
      // browser doesn't reliably send that last request when a window is closed or navigated away, so
      // fire the event itself.
      await guests[1].evaluate(() => window.dispatchEvent(new Event('pagehide')))
      await headline(host, `${A} it is.`).waitFor(RESULT)
      await headline(guests[0], `${A} it is.`).waitFor(RESULT)
    }))

  test('more than 4 tied: 4 are shown, picked at random, and everyone sees the same 4', () =>
    withPeople(async (opened) => {
      const five = ['Thai', 'Japanese', 'Chinese', 'Vietnamese', 'Ramen']
      const { host, guests, everyone } = await playToDraw(opened, ['Sam'], [five, five])
      for (const p of everyone) {
        await p.locator('.h2h-card').first().waitFor()
        await p.getByText('5 cuisines tied. Showing 4, picked at random.').waitFor()
      }
      const [a, b] = await Promise.all(everyone.map(cardNames))
      assert.equal(a.length, 4)
      assert.deepEqual(a, b)
      assert.ok(a.every((name) => five.includes(name)))
      // Both vote for the same one of the four: it wins.
      await vote(host, a[0])
      await vote(guests[0], a[0])
      for (const p of everyone) await headline(p, `${a[0]} it is.`).waitFor(RESULT)
    }))
})
