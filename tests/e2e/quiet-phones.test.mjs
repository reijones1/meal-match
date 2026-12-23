// A phone can go without a word: a flat battery, no signal, a tab that shuts too fast to say so. The
// others must still be able to finish, and someone whose phone is only locked must keep their place.
// Run with:  E2E_DEV_DB=yes npm run test:e2e
// These need supabase/migrations/20261222000002_carry_on_without.sql on the dev database. Without it
// nobody ever counts as quiet, so they are skipped, and say so. They also need
// 20261223000001_quiet_after_20_seconds.sql, or the waits below can be too short.
// Someone counts as quiet after 20 seconds, so the tests spend that time waiting side by side.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createGroup, headline, joinGroup, launch, lobbyOf, lock, MOOD, newPerson, requireDevDatabase, startSwiping, swipeAll, swipeStepOne, unlock, vanish } from './helpers.mjs'

const A = 'Thai'
const B = 'Japanese'
const RESULT = { timeout: 60_000 }
const QUIET = { timeout: 60_000 } // 20 seconds of silence, then up to 5 until the others next look
const TAKEN_OVER = { timeout: 90_000 } // the same, then 15 more in case the host is about to look at their phone

let browser
let spotsQuiet // whether the database has the migration
before(async () => {
  requireDevDatabase()
  browser = await launch()
  const page = await newPerson(browser)
  const asked = page.waitForRequest((r) => r.url().endsWith('/rpc/member_check_in') && r.method() === 'POST')
  await createGroup(page, 'Alex')
  const request = await asked
  const { apikey, authorization } = await request.allHeaders()
  spotsQuiet = await page.evaluate(
    async ({ url, headers }) => (await fetch(url, { method: 'POST', headers, body: JSON.stringify({ p_group_id: crypto.randomUUID() }) })).ok,
    { url: request.url().replace('member_check_in', 'get_quiet_members'), headers: { apikey, authorization, 'Content-Type': 'application/json' } },
  )
  await page.context().close()
})
after(async () => {
  await browser?.close()
})

// Plays with Alex as host and these guests, and closes everything afterwards.
function withGroup(t, guestNames, play) {
  if (!spotsQuiet) return t.skip('needs 20261222000002_carry_on_without.sql on this database')
  return (async () => {
    const { host, guests, code } = await lobbyOf(browser, 'Alex', guestNames)
    const everyone = [host, ...guests]
    try {
      await startSwiping(host, everyone)
      await play({ host, guests, everyone, code })
    } finally {
      await Promise.all(everyone.map((p) => p.context().close().catch(() => {})))
    }
  })()
}

const card = (page) => page.locator('.card-stack > .card:not(.card-peek)')
const nameOnCard = (page) => card(page).locator('h2').textContent()
async function pass(page, times) {
  for (let i = 0; i < times; i += 1) {
    const name = await nameOnCard(page)
    await page.getByRole('button', { name: 'Pass', exact: true }).click()
    await page.waitForFunction((prev) => document.querySelector('.card-stack > .card:not(.card-peek) h2')?.textContent !== prev, name)
  }
}

const carryOnWithout = (page, name) => page.getByRole('button', { name: `Carry on without ${name}` })
const waitingForOne = (page) => page.getByText('Waiting for 1 more person to finish…')
const nowHost = (page) => page.getByText("You're now the host.")

describe('a phone that has gone quiet', { concurrency: 4 }, () => {
  test('is offered to everyone waiting, but not straight away, and the round finishes without it', (t) =>
    withGroup(t, ['Sam', 'Jordan'], async ({ host, guests: [sam, jordan] }) => {
      await pass(sam, 2)
      await vanish(sam)
      const waiting = [host, jordan]
      await Promise.all(waiting.map((p) => swipeAll(p, [MOOD])))
      for (const p of waiting) {
        await waitingForOne(p).waitFor()
        assert.equal(await carryOnWithout(p, 'Sam').count(), 0, 'not offered yet')
      }
      for (const p of waiting) await carryOnWithout(p, 'Sam').waitFor(QUIET)
      // Anyone waiting can, not only the host. Jordan's own signal drops at the first tap.
      let failed = 0
      await jordan.route('**/rpc/carry_on_without', (route) =>
        route.request().method() === 'POST' && failed++ === 0 ? route.abort('internetdisconnected') : route.fallback(),
      )
      await carryOnWithout(jordan, 'Sam').click()
      await jordan.getByText("That didn't work. Check your signal, then try again.").waitFor()
      await carryOnWithout(jordan, 'Sam').click()
      for (const p of waiting) await p.getByText(`You're all in the mood for: ${MOOD}`).waitFor(RESULT)
      await Promise.all(waiting.map((p) => swipeAll(p, [A])))
      for (const p of waiting) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  test('can be the host, in the middle of voting: whoever is left becomes host and finishes', (t) =>
    withGroup(t, ['Sam'], async ({ host, guests: [sam] }) => {
      await pass(host, 2)
      await vanish(host)
      await swipeAll(sam, [MOOD])
      await carryOnWithout(sam, 'Alex').click(QUIET)
      await nowHost(sam).waitFor()
      await swipeStepOne([sam], [])
      await swipeAll(sam, [A])
      await headline(sam, `${A} it is.`).waitFor(RESULT)
    }))

  test("can be the host, done with step 1: someone takes over by themselves, and the host's votes count", (t) =>
    withGroup(t, ['Sam'], async ({ host, guests: [sam] }) => {
      await swipeAll(host, [MOOD])
      await waitingForOne(host).waitFor()
      await waitForVotes(sam, '1 of 2')
      await vanish(host)
      await swipeAll(sam, []) // so only Alex's yes can keep the mood
      await sam.getByText("Choosing what's on the menu…").waitFor()
      await sam.getByText(`You're all in the mood for: ${MOOD}`).waitFor(TAKEN_OVER)
      // Alex still has a place, so step 2 waits for them until Sam says otherwise.
      await swipeAll(sam, [A])
      await carryOnWithout(sam, 'Alex').click(QUIET)
      await headline(sam, `${A} it is.`).waitFor(RESULT)
    }))

  test("can be the host, done with step 2: one of the others takes over, and the host's votes count", (t) =>
    withGroup(t, ['Sam', 'Jordan'], async ({ host, guests, everyone }) => {
      await swipeStepOne(everyone)
      await swipeAll(host, [A])
      await waitForVotes(guests[0], '1 of 3')
      await vanish(host)
      await Promise.all(guests.map((p) => swipeAll(p, [A, B]))) // a draw, if Alex's yes to Thai were lost
      await Promise.any(guests.map((p) => nowHost(p).waitFor(TAKEN_OVER)))
      for (const p of guests) await headline(p, `${A} it is.`).waitFor(RESULT)
      const hosting = await Promise.all(guests.map(isHost))
      assert.equal(hosting.filter(Boolean).length, 1, 'both asked at the same time, and only one is host')
    }))

  test('that was only locked keeps its place, and the round carries on from the same card', (t) =>
    withGroup(t, ['Sam'], async ({ host, guests: [sam], everyone }) => {
      await pass(sam, 2)
      const name = await nameOnCard(sam)
      await lock(sam)
      await swipeAll(host, [MOOD])
      await carryOnWithout(host, 'Sam').waitFor(QUIET)
      await unlock(sam)
      await carryOnWithout(host, 'Sam').waitFor({ state: 'detached' })
      await waitingForOne(host).waitFor()
      assert.equal(await nameOnCard(sam), name)
      await swipeAll(sam, [MOOD])
      for (const p of everyone) await p.getByText(`You're all in the mood for: ${MOOD}`).waitFor(RESULT)
      await Promise.all(everyone.map((p) => swipeAll(p, [B])))
      for (const p of everyone) await headline(p, `${B} it is.`).waitFor(RESULT)
    }))

  test('that was only locked, and is carried on without, says so when it is unlocked, and can join the next round', (t) =>
    withGroup(t, ['Sam'], async ({ host, guests: [sam], code }) => {
      await lock(sam)
      await swipeAll(host, [MOOD])
      await carryOnWithout(host, 'Sam').click(QUIET)
      await host.getByText(`You're all in the mood for: ${MOOD}`).waitFor(RESULT)
      await unlock(sam)
      await sam.getByText("You're no longer in this group.").waitFor()
      await sam.getByRole('button', { name: 'Back to home' }).click()
      await swipeAll(host, [A])
      await headline(host, `${A} it is.`).waitFor(RESULT)
      await host.getByRole('button', { name: 'Play again' }).click()
      await host.locator('.member-list').waitFor()
      await joinGroup(sam, 'Sam', code)
      await sam.locator('.member-list').waitFor()
      await host.locator('.member-list li').nth(1).waitFor()
    }))

  test("doesn't hold up the vote after a draw", (t) =>
    withGroup(t, ['Sam', 'Jordan'], async ({ host, guests: [sam, jordan], everyone }) => {
      await swipeStepOne(everyone)
      await Promise.all(everyone.map((p) => swipeAll(p, [A, B])))
      for (const p of everyone) await headline(p, "It's a draw.").waitFor(RESULT)
      await vanish(jordan)
      const left = [host, sam]
      await vote(host, A)
      await carryOnWithout(host, 'Jordan').waitFor(QUIET)
      assert.equal(await carryOnWithout(sam, 'Jordan').count(), 0, 'Sam has yet to vote, so is not waiting for anyone')
      await vote(sam, A)
      await carryOnWithout(sam, 'Jordan').click(QUIET)
      for (const p of left) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  // The host has to pick after a tie, and their phone has been locked since they voted.
  async function tieWithLockedHost({ host, guests: [sam], everyone }) {
    await swipeStepOne(everyone)
    await Promise.all(everyone.map((p) => swipeAll(p, [A, B])))
    for (const p of everyone) await headline(p, "It's a draw.").waitFor(RESULT)
    await vote(host, A)
    await lock(host)
    await host.waitForTimeout(21_000)
    await vote(sam, B)
    await sam.getByText('Waiting for the host to pick one…').waitFor(RESULT)
  }
  const pickForUs = (page) => page.getByRole('button', { name: 'Just pick for us' })

  test('of a host who has to pick after a tie: someone else picks, and the host comes back as a guest', (t) =>
    withGroup(t, ['Sam'], async (group) => {
      const { host, guests: [sam] } = group
      await tieWithLockedHost(group)
      await pickForUs(sam).click(TAKEN_OVER)
      await headline(sam, /(Thai|Japanese) it is\./).waitFor(RESULT)
      await unlock(host)
      await host.getByText('Your phone went quiet, so someone else is the host now.').waitFor()
      await headline(host, await sam.getByRole('heading', { name: /it is\./ }).textContent()).waitFor()
    }))

  test('of a host who looks at it again when the others are done: they are still the host', (t) =>
    withGroup(t, ['Sam'], async (group) => {
      const { host, guests: [sam] } = group
      await tieWithLockedHost(group)
      await sam.waitForTimeout(5000)
      await unlock(host)
      await sam.waitForTimeout(20_000) // well past the moment Sam would have taken over
      assert.equal(await pickForUs(sam).count(), 0, 'Sam is still a guest')
      await pickForUs(host).click()
      for (const p of [host, sam]) await headline(p, /(Thai|Japanese) it is\./).waitFor(RESULT)
    }))
})

async function vote(page, cuisine) {
  const button = page.getByRole('button', { name: `Vote for ${cuisine}` })
  await button.click(RESULT) // waits until the previews are saved, which is when it can be pressed
  await page.getByText(`You voted for ${cuisine}.`).waitFor()
}

// What the database says when this person's phone next checks in, within 6 seconds or so.
async function isHost(page) {
  const answer = await page.waitForResponse((r) => r.url().endsWith('/rpc/member_check_in') && r.request().method() === 'POST')
  return (await answer.json())[0].is_host
}

// Until this person's phone knows that so many people have finished the step: '1 of 2'.
const waitForVotes = (page, count) => page.getByLabel(`${count} finished`).waitFor()
