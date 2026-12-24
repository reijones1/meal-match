// Solo mode in the live design, from the home page to a restaurant. Google is replaced by scripts/pretend-google.mjs
// (five made-up places), so it costs nothing, and solo play creates no rows in the database.
// Run with:  E2E_DEV_DB=yes npm run test:e2e
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { pretendGoogle } from '../../scripts/pretend-google.mjs'
import { headline, launch, newPerson, requireDevDatabase } from './helpers.mjs'

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173'
const MOOD = 'Noodles & rice'
const BEST = 'The Lemongrass Room'

let browser
before(async () => {
  requireDevDatabase()
  browser = await launch()
})
after(async () => {
  await browser?.close()
})

const button = (page, name) => page.getByRole('button', { name, exact: true })
const placeNames = (page) => page.locator('.restaurant-name').allTextContents()

async function openSolo(t) {
  const page = await newPerson(browser)
  t.after(() => page.context().close())
  await page.addInitScript(pretendGoogle)
  await page.goto(`${BASE_URL}/?design=delivery-painted`)
  await page.addStyleTag({ content: '.lab-toggle,.lab-panel{display:none!important}' })
  await button(page, 'Play solo').click()
  await headline(page, 'Swipe on your own.').waitFor()
  return page
}

async function swipeOne(page, wanted) {
  const name = await page.locator('.float-card h2').textContent()
  await button(page, wanted(name) ? 'Yes please' : 'Pass').click()
  await page.waitForFunction((last) => document.querySelector('.float-card h2')?.textContent !== last, name)
  return name
}

// Swipes as many cards as the progress count says are left, and returns their names.
async function swipeDeck(page, wanted) {
  await page.locator('.float-card h2').waitFor()
  const [, now, total] = (await page.locator('.deck-progress').textContent()).match(/(\d+) of (\d+)/)
  const seen = []
  for (let i = Number(now); i <= Number(total); i++) seen.push(await swipeOne(page, wanted))
  return seen
}

// Both steps: the one mood, then the cuisines in `likes`.
async function playRound(page, likes) {
  await button(page, 'Start swiping').click()
  const moods = await swipeDeck(page, (name) => name === MOOD)
  const cuisines = await swipeDeck(page, (name) => likes.includes(name))
  return { moods, cuisines }
}

describe('solo mode', () => {
  test('moods, then cuisines that fit, then the best three places and one answer', async (t) => {
    const page = await openSolo(t)
    const { moods, cuisines } = await playRound(page, ['Thai'])
    assert.equal(moods.length, 6)
    const fits = await page.evaluate(async (title) => {
      const [{ moods: all }, { cuisines: every }] = await Promise.all([import('/src/data/moods.js'), import('/src/data/cuisines.js')])
      const { id } = all.find((m) => m.title === title)
      return every.filter((c) => c.moods.includes(id)).map((c) => c.name)
    }, MOOD)
    assert.ok(cuisines.length >= 4 && cuisines.every((name) => fits.includes(name)), `unexpected cuisines: ${cuisines}`)

    await headline(page, 'Thai it is.').waitFor()
    await button(page, `Pick ${BEST}`).waitFor()
    assert.equal((await placeNames(page)).length, 3)

    await button(page, 'See all 5 places').click()
    await button(page, 'Back to the first three').waitFor()
    assert.equal((await placeNames(page)).length, 5)
    await button(page, 'Back to the first three').click()

    await button(page, `Pick ${BEST}`).click()
    await headline(page, `${BEST} it is.`).waitFor()
    await page.getByText('This is the place.').waitFor()
    await button(page, 'Send to a friend').waitFor()

    await button(page, 'Pick somewhere else').click()
    await headline(page, 'Thai it is.').waitFor()
    assert.equal((await placeNames(page)).length, 3)
  })

  test('Cheapest puts the cheapest places in the first three', async (t) => {
    const page = await openSolo(t)
    await playRound(page, ['Thai'])
    await button(page, 'Cheapest').click()
    await page.waitForFunction(() => document.querySelectorAll('.restaurant-name')[1]?.textContent === 'Chilli & Lime Kitchen')
    assert.deepEqual((await placeNames(page)).slice(0, 2), [BEST, 'Chilli & Lime Kitchen'])
  })

  test('several cuisines liked: pick one. A refresh keeps the place in the round and the pick', async (t) => {
    const page = await openSolo(t)
    await button(page, 'Start swiping').click()
    await swipeOne(page, () => false)
    await page.locator('.deck-progress', { hasText: '2 of 6' }).waitFor()
    await page.reload()
    await page.locator('.deck-progress', { hasText: '2 of 6' }).waitFor()

    await swipeDeck(page, () => true)
    let left = 2
    await swipeDeck(page, () => left-- > 0)
    await headline(page, 'You liked 2.').waitFor()
    await button(page, 'Just pick for me').click()
    const title = page.locator('.result-headline')
    await title.waitFor()
    const winner = await title.textContent()
    await page.reload()
    await title.waitFor()
    assert.equal(await title.textContent(), winner)

    await button(page, 'Back to home').click()
    await page.reload()
    await button(page, 'Play solo').waitFor() // going home forgets the round
  })

  test('a mood and a cuisine switched off never come up, and there is no Craving setting', async (t) => {
    const page = await openSolo(t)
    await button(page, 'Session settings').click()
    assert.equal(await page.getByText('Craving and Not tonight').count(), 0)
    await page.getByRole('group', { name: 'Moods' }).getByRole('button', { name: 'Spicy & bold' }).click()
    await page.getByText('Choose cuisines').click()
    await button(page, 'Thai').click()
    await page.keyboard.press('Escape')
    const { moods, cuisines } = await playRound(page, [])
    assert.equal(moods.length, 5)
    assert.ok(!moods.includes('Spicy & bold'))
    assert.ok(!cuisines.includes('Thai'))
    await headline(page, 'Nothing got a yes.').waitFor()
  })

  test('when the search fails, Try again searches again', async (t) => {
    const page = await openSolo(t)
    await page.evaluate(() => {
      const { Place } = window.google.maps
      const search = Place.searchByText
      Place.searchByText = async () => {
        Place.searchByText = search
        throw new TypeError('Failed to fetch')
      }
    })
    await playRound(page, ['Thai'])
    await button(page, 'Try again').click()
    await button(page, `Pick ${BEST}`).waitFor()
  })
})
