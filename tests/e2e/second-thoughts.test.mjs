// Changing your mind: the phone's Back button, undoing a swipe, and getting back to a result after leaving it.
// Uses the live design (v3), because Undo and "Back to the result" are only drawn there.
// Run with:  E2E_DEV_DB=yes npm run test:e2e
process.env.E2E_DESIGN = 'delivery-painted'
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { headline, launch, lobbyOf, newPerson, refresh, requireDevDatabase } from './helpers.mjs'

const SOON = { timeout: 30_000 }
let browser
before(async () => {
  requireDevDatabase()
  browser = await launch()
})
after(async () => {
  await browser?.close()
})

const button = (page, name) => page.getByRole('button', { name, exact: true })
const undo = (page) => button(page, 'Undo last swipe')
const nameOnCard = (page) => page.locator('.float-card h2').textContent()

async function swipe(page, choice) {
  const name = await nameOnCard(page)
  await button(page, choice).click()
  await page.waitForFunction((previous) => document.querySelector('.float-card h2')?.textContent !== previous, name)
  return name
}
async function swipeRest(page, likes = []) {
  while (await page.locator('.float-card h2').count()) await swipe(page, likes.includes(await nameOnCard(page)) ? 'Yes please' : 'Pass')
}
const start = async (host, everyone) => {
  await button(host, 'Start swiping').click()
  await Promise.all(everyone.map((p) => p.locator('.float-card h2').waitFor(SOON)))
}
// Votes this person has saved, straight from the database.
const savedVotes = (page) =>
  page.evaluate(async () => {
    const { fetchGroupSwipes } = await import('/src/lib/swipes.js')
    const { readSession } = await import('/src/lib/savedSession.js')
    const { group, memberId } = readSession()
    const rows = await fetchGroupSwipes(group.id)
    return Object.fromEntries(rows.filter((r) => r.member_id === memberId).map((r) => [r.cuisine_name, r.liked]))
  })

async function withGroup(guestNames, play) {
  const { host, guests } = await lobbyOf(browser, 'Alex', guestNames)
  const everyone = [host, ...guests]
  try {
    await play({ host, guests, everyone })
  } finally {
    await Promise.all(everyone.map((p) => p.context().close().catch(() => {})))
  }
}

describe('the Back button', () => {
  test('goes home from How it works, solo and the join form, and home itself keeps nothing extra', async () => {
    const page = await newPerson(browser)
    try {
      for (const name of ['How it works', 'Play solo', 'Start a group', 'Have a code? Join a group']) {
        await button(page, name).click()
        await button(page, 'Start a group').waitFor({ state: 'detached' })
        await page.goBack()
        await button(page, 'Play solo').waitFor()
      }
      // Home reached with the app's own button: one Back leaves the site, as it should.
      await button(page, 'Play solo').click()
      await button(page, 'Back to home').click()
      await page.waitForFunction(() => !window.history.state?.dishagree)
    } finally {
      await page.context().close()
    }
  })

  test('asks before leaving a group, also after a refresh, and leaving really leaves', () =>
    withGroup(['Sam'], async ({ host, guests: [sam], everyone }) => {
      await start(host, everyone)
      const question = sam.getByRole('dialog', { name: 'Leave the group?' })
      await sam.goBack()
      await question.waitFor()
      await button(sam, 'Stay').click()
      await question.waitFor({ state: 'detached' })
      await swipe(sam, 'Pass') // still in the round

      await refresh(sam)
      await sam.locator('.float-card h2').waitFor(SOON)
      await sam.goBack()
      await question.waitFor()
      await button(sam, 'Leave group').click()
      await button(sam, 'Start a group').waitFor()
      await host.getByText('0 of 1 finished').waitFor(SOON)
    }))
})

describe('undoing a swipe', () => {
  test('brings back the card, and only the second answer is saved', () =>
    withGroup(['Sam'], async ({ host, everyone }) => {
      await start(host, everyone)
      assert.equal(await undo(host).count(), 0, 'nothing to undo yet')
      const slip = await swipe(host, 'Yes please')
      await undo(host).click()
      await host.getByText('1 of 6').waitFor()
      assert.equal(await nameOnCard(host), slip)
      assert.equal(await undo(host).count(), 0, 'one step back at most')
      await swipe(host, 'Pass')

      // Refreshing doesn't lose the swipe that's being held, or the chance to undo it.
      await refresh(host)
      await host.getByText('2 of 6').waitFor(SOON)
      await undo(host).waitFor()
      await swipeRest(host)
      await headline(host, "You're done.").waitFor()
      const deadline = Date.now() + 15_000
      let votes = {}
      while (Object.keys(votes).length < 6 && Date.now() < deadline) votes = await savedVotes(host)
      assert.equal(Object.keys(votes).length, 6, 'every card is saved, the last one too')
      assert.equal(votes[slip], false)
    }))

  test('works on your own too, all the way back', async () => {
    const page = await newPerson(browser)
    try {
      await button(page, 'Play solo').click()
      await button(page, 'Start swiping').click()
      const first = await swipe(page, 'Yes please')
      await swipe(page, 'Yes please')
      await undo(page).click()
      await page.getByText('2 of 6').waitFor()
      await undo(page).click()
      await page.getByText('1 of 6').waitFor()
      assert.equal(await nameOnCard(page), first)
      // A refresh keeps the round, and Back still goes home rather than off the site.
      await swipe(page, 'Pass')
      await refresh(page)
      await page.getByText('2 of 6').waitFor()
      await undo(page).click()
      assert.equal(await nameOnCard(page), first)
      for (let i = 0; i < 6; i += 1) await swipe(page, 'Pass') // just the moods: the cuisines follow straight away
      await page.getByText('1 of 10').waitFor(SOON)
      assert.equal(await undo(page).count(), 0, 'the moods are settled once the cuisines are chosen')
      await swipeRest(page)
      await headline(page, 'Nothing got a yes.').waitFor()
      await button(page, 'Restart').click()
      await button(page, 'Start swiping').click()
      await swipe(page, 'Pass')
      await refresh(page)
      await page.getByText('2 of 6').waitFor()
      await page.goBack()
      await button(page, 'Play solo').waitFor()
    } finally {
      await page.context().close()
    }
  })
})

describe('after the result', () => {
  test('it says how many said yes, and a guest who taps Play again too soon can get back', () =>
    withGroup(['Sam', 'Priya'], async ({ host, guests, everyone }) => {
      const [sam] = guests
      await start(host, everyone)
      await swipe(host, 'Pass')
      await Promise.all([swipeRest(host, ['Noodles & rice']), swipeRest(guests[0], ['Noodles & rice']), swipeRest(guests[1], ['Noodles & rice'])])
      await Promise.all(everyone.map((p) => p.getByText('1 of 10').or(p.getByText('1 of 9')).waitFor(SOON)))
      await swipeRest(host, ['Thai'])
      await host.getByText('Waiting for Sam and Priya…').waitFor()
      await host.getByRole('region', { name: 'What you said yes to' }).getByText('Thai').waitFor()
      await Promise.all([swipeRest(sam, ['Thai']), swipeRest(guests[1])])
      for (const p of everyone) {
        await headline(p, 'Thai it is.').waitFor(SOON)
        await p.getByText('2 of 3 said yes.').waitFor(SOON)
      }

      await button(sam, 'Play again').click()
      await button(sam, 'Back to the result').click()
      await headline(sam, 'Thai it is.').waitFor(SOON)
      // Refreshing in the lobby used to lose the way back for good.
      await button(sam, 'Play again').click()
      await refresh(sam)
      await button(sam, 'Back to the result').waitFor(SOON)

      // Someone who joins once the host has reopened the group never had that result.
      await button(host, 'Play again').click()
      const code = (await host.locator('.room-code-display').textContent()).trim()
      await sam.locator('.member-list li').nth(2).waitFor(SOON)
      const late = await newPerson(browser)
      try {
        await button(late, 'Have a code? Join a group').click()
        await late.getByLabel('Your name').fill('Leo')
        await late.getByLabel('Join code').fill(code)
        await late.getByLabel('Join code').press('Enter')
        await late.locator('.member-list li').nth(3).waitFor(SOON)
        await late.waitForTimeout(6000) // its own check runs every five seconds
        assert.equal(await button(late, 'Back to the result').count(), 0)
      } finally {
        await late.context().close()
      }
    }))
})
