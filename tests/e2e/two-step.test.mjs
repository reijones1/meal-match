// The two-step round: six moods first, then the cuisines in the moods the group liked.
// Google is blocked (helpers.mjs), so step 2 is built without the "enough places nearby" filter.
// Run with:  E2E_DEV_DB=yes npm run test:e2e   (needs the mood deck migration applied on dev)
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch, lobbyOf, MOOD, requireDevDatabase, startSwiping, swipeStepOne } from './helpers.mjs'

const MOODS = ['Light & fresh', 'Warm & comforting', 'Spicy & bold', 'Noodles & rice', 'Grill & smoke', 'Something different']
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

// Names of every card in the deck, swiping them all (liking the ones named in `likes`).
async function swipeCollecting(page, likes) {
  const seen = []
  for (;;) {
    const card = page.locator('.card-stack > .card:not(.card-peek)')
    if (!(await card.count())) return seen
    const name = await card.locator('h2').textContent()
    seen.push(name)
    await page.getByRole('button', { name: likes.includes(name) ? 'Yes' : 'Pass', exact: true }).click()
    await page.waitForFunction((prev) => document.querySelector('.card-stack > .card:not(.card-peek) h2')?.textContent !== prev, name)
  }
}

describe('two steps', () => {
  test('step 1 is the six moods; step 2 says which moods were kept and holds only their cuisines', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      for (const p of everyone) await p.getByText('Step 1 of 2').waitFor()

      const [hostSaw, guestSaw] = await Promise.all(everyone.map((p) => swipeCollecting(p, [MOOD])))
      assert.deepEqual([...hostSaw].sort(), [...MOODS].sort())
      assert.deepEqual([...guestSaw].sort(), [...MOODS].sort())

      for (const p of everyone) {
        await p.getByText('Step 2 of 2').waitFor({ timeout: 60_000 })
        await p.getByText(`You're all in the mood for: ${MOOD}`).waitFor()
        await p.locator('.card-stack .card').first().waitFor()
        // Nothing was checked against Google here, so the "good options near you" line must not appear.
        assert.equal(await p.getByText('Only cuisines with good options near you.').count(), 0)
      }
      const [a, b] = await Promise.all(everyone.map((p) => swipeCollecting(p, [])))
      const nine = ['Burmese', 'Chinese', 'Indonesian', 'Japanese', 'Malaysian', 'Ramen', 'Taiwanese', 'Thai', 'Vietnamese']
      assert.deepEqual([...a].sort(), nine)
      assert.deepEqual([...b].sort(), nine)
      // Everyone liked a mood but no cuisine: moods must not count towards the result.
      for (const p of everyone) await p.getByRole('heading', { name: 'Nothing got a yes.' }).waitFor(RESULT)
    }))

  test('if nobody likes a mood, step 2 is a mixed deck with at most two cuisines per mood', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone, [])
      for (const p of everyone) await p.getByText("Nobody picked a mood, so here's a bit of everything.").waitFor()
      const [a, b] = await Promise.all(everyone.map((p) => swipeCollecting(p, [])))
      assert.ok(a.length >= 6 && a.length <= 12, `mixed deck had ${a.length} cards`)
      assert.deepEqual([...a].sort(), [...b].sort())
    }))

  test('the deck-size setting sets the number of cuisine cards in step 2', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await host.getByRole('button', { name: 'Session settings' }).click()
      await host.getByRole('dialog').getByRole('button', { name: '5', exact: true }).click()
      await host.getByRole('dialog').getByRole('button', { name: /close|done/i }).click()
      await startSwiping(host, everyone)
      // Liking every mood keeps three of them, which together hold well over 5 cuisines.
      await swipeStepOne(everyone, MOODS)
      const [a] = await Promise.all(everyone.map((p) => swipeCollecting(p, [])))
      assert.equal(a.length, 5)
    }))
})
