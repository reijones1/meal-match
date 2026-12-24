// Once a cuisine has won, the best three places on the group's list go to a vote, and every phone ends up with the
// same one. Google is blocked (helpers.mjs), so the lists here are made up, and saved as the host's app would.
// Run with:  E2E_DEV_DB=yes npm run test:e2e
// These need supabase/migrations/20261223000002_place_vote.sql on the dev database. Without it a round ends on the
// list, so all but the last test are skipped, and say so. Any design with the vote will do, except where it says.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { closeTab, headline, launch, lobbyOf, lock, newPerson, refresh, requireDevDatabase, startSwiping, swipeAll, swipeStepOne, unlock, vanish } from './helpers.mjs'

const CUISINE = 'Thai'
const SOON = { timeout: 20_000 } // a live update, or a phone's own check 5 seconds later if it missed that
const LEFT = { timeout: 45_000 } // someone who closes their tab has 15 seconds to come back
const A_MINUTE = { timeout: 90_000 }

const place = (id, name, bestScore) => ({
  id: `made-up-${id}`, name, bestScore, rating: 4.5, reviewCount: 340, address: '4 Sample Road, London', location: { lat: 51.51, lng: -0.13 },
  priceLevel: 'MODERATE', distanceMiles: 0.4, minMinutes: 9, maxMinutes: 14, avgMinutes: 11, durationText: '12 min',
})
const namesOf = (places) => places.map((p) => p.name)
// Best first, like a real one.
const LIST = [
  place(1, 'Basil & Lime', 0.9),
  place(2, 'The Lemongrass Room', 0.8),
  place(3, 'Mango Tree Kitchen', 0.7),
  place(4, 'Chilli Garden', 0.6),
  place(5, 'Little Mekong', 0.5),
]
const [FIRST, SECOND, THIRD] = namesOf(LIST)
const ELSEWHERE = [place(6, 'Papaya House', 0.9), place(7, 'Night Market Noodles', 0.8), place(8, 'Tamarind Lane', 0.7)]

let browser
let hasVote // whether the database has the migration
before(async () => {
  requireDevDatabase()
  browser = await launch()
  const page = await newPerson(browser)
  hasVote = await page.evaluate(async () => {
    const { supabase } = await import('/src/lib/supabase.js')
    const { error } = await supabase.rpc('open_place_vote', { p_group_id: crypto.randomUUID() })
    return error?.code !== 'PGRST202' // no such function
  })
  await page.context().close()
})
after(async () => {
  await browser?.close()
})

// What the host's app does when a cuisine wins without a round: "pick something you've had before".
const pickCuisine = (host) =>
  host.evaluate(async (cuisine) => {
    const { createGroupTally } = await import('/src/lib/groupTallies.js')
    const { readSession } = await import('/src/lib/savedSession.js')
    const { recordSessionResult } = await import('/src/lib/sessionResults.js')
    const { id } = readSession().group
    await createGroupTally(id, [cuisine], cuisine)
    await recordSessionResult(id, cuisine)
  }, CUISINE)

// What it does once Google has answered.
const saveList = (host, restaurants) =>
  host.evaluate(
    async ({ cuisine, restaurants }) => {
      const { supabase } = await import('/src/lib/supabase.js')
      const { readSession } = await import('/src/lib/savedSession.js')
      const list = { group_id: readSession().group.id, cuisine_name: cuisine, search_center: { lat: 51.508, lng: -0.128 }, restaurants, radius_miles: 5 }
      const { error } = await supabase.from('group_restaurant_results').upsert(list, { onConflict: 'group_id' })
      if (error) throw new Error(error.message)
    },
    { cuisine: CUISINE, restaurants },
  )

// Calls one of the database's own functions as this person.
const ask = (page, name, args) =>
  page.evaluate(
    async ({ name, args }) => {
      const { supabase } = await import('/src/lib/supabase.js')
      const { data, error } = await supabase.rpc(name, args)
      if (error) throw new Error(error.message)
      return data
    },
    { name, args },
  )

// Alex hosts and these people join. Closes everything afterwards.
async function withGroup(guestNames, play) {
  const { host, guests } = await lobbyOf(browser, 'Alex', guestNames)
  const everyone = [host, ...guests]
  try {
    await play({ host, guests, everyone })
  } finally {
    await Promise.all(everyone.map((p) => p.context().close().catch(() => {})))
  }
}

const ifItHasTheVote = (t, run) => (hasVote ? run() : t.skip('needs 20261223000002_place_vote.sql on this database'))

// The same, from the moment the vote is on every phone.
const withVote = (t, guestNames, play) =>
  ifItHasTheVote(t, () =>
    withGroup(guestNames, async (group) => {
      const { host, everyone } = group
      await pickCuisine(host)
      for (const p of everyone) await headline(p, `${CUISINE} it is.`).waitFor(SOON)
      await saveList(host, LIST)
      for (const p of everyone) await line(p, `Pick where to go. 0 of ${everyone.length} have voted.`).waitFor(SOON)
      await play(group)
    }),
  )

const line = (page, text) => page.getByText(text, { exact: true })
const voteButton = (page, name) => page.getByRole('button', { name: `Vote for ${name}` })
const decideNow = (page) => page.getByRole('button', { name: 'Decide now' })
const seeAll = (page, count) => page.getByRole('button', { name: `See all ${count} places` })
const namesOn = (page) => page.locator('.restaurant-name').allTextContents()

async function vote(page, name) {
  await voteButton(page, name).click()
  await page.getByText(`You voted for ${name}.`).waitFor(SOON)
}
async function everyoneGets(people, name, why) {
  for (const p of people) {
    await headline(p, `${name} it is.`).waitFor(SOON)
    await line(p, why).waitFor()
  }
}

describe('the vote on a restaurant', { concurrency: 4 }, () => {
  const otherDesign = (process.env.E2E_DESIGN ?? 'meal-match') !== 'meal-match' && 'swipes by the wording of the meal-match design'
  test('after a whole round: the best three places, one vote each, and everyone gets the same one', { skip: otherDesign }, (t) =>
    ifItHasTheVote(t, () =>
      withGroup(['Sam', 'Jordan'], async ({ host, guests: [sam, jordan], everyone }) => {
        await startSwiping(host, everyone)
        await swipeStepOne(everyone)
        await Promise.all(everyone.map((p) => swipeAll(p, [CUISINE])))
        for (const p of everyone) await headline(p, `${CUISINE} it is.`).waitFor({ timeout: 60_000 })
        await saveList(host, LIST)
        for (const p of everyone) {
          await line(p, 'Pick where to go. 0 of 3 have voted.').waitFor(SOON)
          assert.deepEqual(await namesOn(p), [FIRST, SECOND, THIRD])
        }

        await vote(sam, THIRD)
        await line(sam, `You voted for ${THIRD}. 1 of 3 have voted.`).waitFor()
        for (const name of [FIRST, SECOND]) assert.equal(await voteButton(sam, name).isDisabled(), true, 'one vote each')
        // The others see that someone has voted, and nothing about who or what for.
        await line(host, 'Pick where to go. 1 of 3 have voted.').waitFor(SOON)
        assert.doesNotMatch(await host.locator('body').innerText(), /Sam|Your vote|\b\d+ votes?\b/)

        await vote(host, THIRD)
        await voteButton(jordan, FIRST).click()
        await everyoneGets(everyone, THIRD, "Everyone's voted. This is the place.")
      }),
    ))

  test('the host switches to the cheapest: the vote starts again on every phone, and Best brings the first three back', (t) =>
    ifItHasTheVote(t, () =>
      withGroup(['Sam'], async ({ host, guests: [sam], everyone }) => {
        const [a, b, c, d, e] = LIST
        const priced = [{ ...a, priceLevel: 'EXPENSIVE' }, b, { ...c, priceLevel: null }, { ...d, priceLevel: 'INEXPENSIVE' }, { ...e, priceLevel: 'INEXPENSIVE', rating: 4.8 }]
        await pickCuisine(host)
        for (const p of everyone) await headline(p, `${CUISINE} it is.`).waitFor(SOON)
        await saveList(host, priced)
        for (const p of everyone) await line(p, 'Pick where to go. 0 of 2 have voted.').waitFor(SOON)
        await line(sam, 'The best nearby. The host can switch to the cheapest.').waitFor()
        assert.equal(await sam.getByRole('button', { name: 'Cheapest' }).count(), 0)
        await vote(sam, FIRST)

        await host.getByRole('button', { name: 'Cheapest' }).click()
        for (const p of everyone) {
          await line(p, 'Here are some new places. Pick where to go. 0 of 2 have voted.').waitFor(SOON)
          assert.deepEqual(await namesOn(p), ['Little Mekong', 'Chilli Garden', SECOND])
        }
        await line(sam, 'The cheapest nearby. The host can switch to the best.').waitFor(SOON)

        // The whole list is in the same order, and a refresh keeps it.
        await seeAll(host, LIST.length).click()
        assert.equal((await namesOn(host))[0], 'Little Mekong')
        await host.getByRole('button', { name: 'Back to the vote' }).click()
        await refresh(host)
        await voteButton(host, 'Little Mekong').waitFor(SOON)
        assert.equal(await host.getByRole('button', { name: 'Cheapest' }).getAttribute('aria-pressed'), 'true')

        await host.getByRole('button', { name: 'Best', exact: true }).click()
        for (const p of everyone) await voteButton(p, FIRST).waitFor(SOON)
        assert.deepEqual(await namesOn(sam), [FIRST, SECOND, THIRD])
        await vote(sam, SECOND)
        await voteButton(host, SECOND).click() // the last vote closes it straight away
        await everyoneGets(everyone, SECOND, "Everyone's voted. This is the place.")
        assert.equal(await host.getByRole('button', { name: 'Cheapest' }).count(), 0)
      })))

  test('what each place is like: there without a tap, asked once each, and the vote carries on without one', (t) =>
    ifItHasTheVote(t, () =>
      withGroup(['Sam'], async ({ host, guests: [sam] }) => {
        await host.evaluate(() => {
          window.questions = []
          window.describePlace = async (placeId) => {
            window.questions.push(placeId)
            await new Promise((resolve) => (window.answerNow = [...(window.answerNow ?? []), resolve]))
            if (placeId === 'made-up-2') return Response.json({ error: 'pretend' }, { status: 502 })
            return Response.json({ text: `About ${placeId}\nOrder the green curry\nLively`, sources: [{ name: `Map of ${placeId}`, url: `https://maps.google.com/?q=${placeId}` }] })
          }
        })
        await pickCuisine(host)
        await headline(host, `${CUISINE} it is.`).waitFor(SOON)
        await saveList(host, LIST)
        await host.getByText('Reading the reviews…').nth(2).waitFor(SOON)
        const buttonTop = async () => (await voteButton(host, THIRD).boundingBox()).y
        const before = await buttonTop()
        await host.evaluate(() => window.answerNow.forEach((answer) => answer()))

        const texts = host.locator('.place-description-text')
        await texts.nth(1).waitFor()
        assert.equal(await buttonTop(), before, 'the vote buttons moved when the descriptions arrived')
        assert.deepEqual(await texts.allTextContents(), ['made-up-1', 'made-up-3'].map((id) => `About ${id}\nOrder the green curry\nLively`))
        await host.getByText('From Google Maps').first().click()
        assert.equal(await host.getByRole('link', { name: 'Map of made-up-1' }).getAttribute('href'), 'https://maps.google.com/?q=made-up-1')
        await host.getByText('No description for this one.').waitFor()

        await seeAll(host, LIST.length).click()
        await host.getByRole('button', { name: 'Back to the vote' }).click()
        await texts.nth(1).waitFor()
        assert.deepEqual(await host.evaluate(() => window.questions.sort()), ['made-up-1', 'made-up-2', 'made-up-3'])

        // Sam's phone has had its limit for the day: no descriptions, and the vote is as it was.
        await voteButton(sam, FIRST).waitFor(SOON)
        assert.equal(await sam.locator('.place-description').count(), 0)
        await vote(host, SECOND)
      })))

  test('a tie goes to the place higher on the list, and anyone can send it to the chat', (t) =>
    withVote(t, ['Sam'], async ({ host, guests: [sam], everyone }) => {
      await vote(host, THIRD)
      await voteButton(sam, SECOND).click()
      await everyoneGets(everyone, SECOND, 'It was a tie, so this is the one higher on the list.')
      assert.match(await sam.getByRole('link', { name: `Get directions to ${SECOND}` }).getAttribute('href'), /destination_place_id=made-up-2/)
      // The phone's real share menu can't be opened here, so this is what the app hands to it.
      await sam.evaluate(() => {
        navigator.share = async (message) => {
          window.sentToChat = message
        }
      })
      await sam.getByRole('button', { name: 'Send to the chat' }).click()
      await sam.waitForFunction(() => window.sentToChat)
      const url = 'https://www.google.com/maps/search/?api=1&query=The+Lemongrass+Room&query_place_id=made-up-2'
      assert.deepEqual(await sam.evaluate(() => window.sentToChat), { text: SECOND, url })
    }))

  test('the host can decide on the votes so far, or with none at all', (t) =>
    withVote(t, ['Sam', 'Jordan'], async ({ host, guests: [sam], everyone }) => {
      await vote(sam, SECOND)
      assert.equal(await decideNow(sam).count(), 0, 'not for a guest, or not yet')
      await decideNow(host).click()
      await everyoneGets(everyone, SECOND, 'It had the most votes. This is the place.')
      // The host changes the search area, which starts it again.
      await saveList(host, ELSEWHERE)
      for (const p of everyone) await line(p, 'Here are some new places. Pick where to go. 0 of 3 have voted.').waitFor(SOON)
      await decideNow(host).click()
      await everyoneGets(everyone, ELSEWHERE[0].name, 'Nobody voted, so this is the one at the top of the list.')
    }))

  test("a host whose phone has died doesn't hold it up: after a minute, anyone who has voted can decide", (t) =>
    withVote(t, ['Sam', 'Jordan'], async ({ host, guests }) => {
      const [sam, jordan] = guests
      await vanish(host)
      await vote(sam, SECOND)
      assert.equal(await decideNow(sam).count(), 0, 'not straight away')
      await decideNow(sam).waitFor(A_MINUTE)
      assert.equal(await decideNow(jordan).count(), 0, "Jordan hasn't voted")
      await decideNow(sam).click()
      await everyoneGets(guests, SECOND, 'It had the most votes. This is the place.')
    }))

  test("someone who closes the app doesn't hold it up either", (t) =>
    withVote(t, ['Sam', 'Jordan'], async ({ host, guests: [sam, jordan] }) => {
      await vote(host, THIRD)
      await vote(sam, THIRD)
      await closeTab(jordan)
      for (const p of [host, sam]) {
        await headline(p, `${THIRD} it is.`).waitFor(LEFT)
        await line(p, "Everyone's voted. This is the place.").waitFor()
      }
    }))

  test("a refresh keeps your vote, and the answer doesn't need the host's phone", (t) =>
    withVote(t, ['Sam'], async ({ host, guests: [sam] }) => {
      await vote(host, SECOND)
      await refresh(host)
      await line(host, `You voted for ${SECOND}. 1 of 2 have voted.`).waitFor(SOON)
      assert.equal(await voteButton(host, FIRST).isDisabled(), true)
      // Locked, and with no signal.
      await lock(host)
      await host.context().setOffline(true)
      await voteButton(sam, SECOND).click()
      await everyoneGets([sam], SECOND, "Everyone's voted. This is the place.")
      await host.context().setOffline(false)
      await unlock(host)
      await everyoneGets([host], SECOND, "Everyone's voted. This is the place.")
      await refresh(host)
      await everyoneGets([host], SECOND, "Everyone's voted. This is the place.")
    }))

  test('the whole list is a tap away, and the answer brings you back from it', (t) =>
    withVote(t, ['Sam'], async ({ host, guests: [sam] }) => {
      await seeAll(sam, 5).click()
      await headline(sam, `${CUISINE} it is.`).waitFor()
      assert.deepEqual(await namesOn(sam), namesOf(LIST))
      await sam.getByRole('button', { name: 'Back to the vote' }).click()
      await vote(sam, FIRST)
      await seeAll(sam, 5).click()
      await voteButton(host, FIRST).click()
      await everyoneGets([sam], FIRST, "Everyone's voted. This is the place.")
      await seeAll(sam, 5).click()
      assert.deepEqual(await namesOn(sam), namesOf(LIST))
      await sam.getByRole('button', { name: `Back to ${FIRST}` }).click()
      await headline(sam, `${FIRST} it is.`).waitFor()
    }))

  test('a new search area starts it again, but more places further down the list do not', (t) =>
    withVote(t, ['Sam'], async ({ host, guests: [sam], everyone }) => {
      await vote(host, SECOND)
      await saveList(host, [...LIST, place(9, 'Further Out', 0.1)])
      await seeAll(host, 6).waitFor(SOON)
      await line(host, `You voted for ${SECOND}. 1 of 2 have voted.`).waitFor()

      await saveList(host, ELSEWHERE)
      for (const p of everyone) {
        await line(p, 'Here are some new places. Pick where to go. 0 of 2 have voted.').waitFor(SOON)
        assert.deepEqual(await namesOn(p), namesOf(ELSEWHERE))
      }
      const name = ELSEWHERE[2].name
      await vote(host, name)
      await voteButton(sam, name).click()
      await everyoneGets(everyone, name, "Everyone's voted. This is the place.")
    }))

  test('playing again starts a new vote, without the last one in it', (t) =>
    withVote(t, ['Sam'], async ({ host, guests: [sam], everyone }) => {
      await vote(host, SECOND)
      await voteButton(sam, SECOND).click()
      await everyoneGets(everyone, SECOND, "Everyone's voted. This is the place.")
      for (const p of everyone) {
        await p.getByRole('button', { name: 'Play again' }).click()
        await p.locator('.member-list').waitFor()
      }
      await host.locator('.history-section').getByRole('button', { name: CUISINE }).click()
      for (const p of everyone) await headline(p, `${CUISINE} it is.`).waitFor(SOON)
      await saveList(host, LIST)
      for (const p of everyone) {
        await line(p, 'Pick where to go. 0 of 2 have voted.').waitFor(SOON)
        assert.equal(await voteButton(p, SECOND).isEnabled(), true)
      }
    }))

  test("a vote that doesn't get through says so, and trying again counts it once", (t) =>
    withVote(t, ['Sam'], async ({ host, guests: [sam] }) => {
      let failed = 0
      await sam.route('**/rpc/cast_place_vote', (route) =>
        route.request().method() === 'POST' && failed++ === 0 ? route.abort('internetdisconnected') : route.fallback(),
      )
      await voteButton(sam, FIRST).click()
      await sam.getByText("That didn't work. Check your signal, then try again.").waitFor()
      await vote(sam, FIRST)
      await line(host, 'Pick where to go. 1 of 2 have voted.').waitFor(SOON)
    }))

  test('two last votes at the same moment: one of them settles it, every time', (t) =>
    withVote(t, ['Sam'], async ({ host, guests: [sam], everyone }) => {
      const groupId = await host.evaluate(async () => (await import('/src/lib/savedSession.js')).readSession().group.id)
      for (let round = 1; round <= 10; round += 1) {
        const places = LIST.map((p) => ({ ...p, id: `${p.id}-round-${round}` }))
        await saveList(host, places)
        const { id } = await ask(host, 'open_place_vote', { p_group_id: groupId })
        const answers = await Promise.all(everyone.map((p, i) => ask(p, 'cast_place_vote', { p_ballot_id: id, p_place_id: places[i].id })))
        const settled = answers.filter((answer) => answer.chosen_place_id)
        assert.deepEqual(settled.map((answer) => [answer.voted, answer.chosen_place_id]), [[2, places[0].id]], `round ${round}`)
      }
      await everyoneGets([host, sam], FIRST, 'It was a tie, so this is the one higher on the list.')
    }))

  test('one place on its own is just a list', (t) =>
    ifItHasTheVote(t, () =>
      withGroup(['Sam'], async ({ host, everyone }) => {
        await pickCuisine(host)
        await saveList(host, LIST.slice(0, 1))
        for (const p of everyone) {
          await p.getByText(FIRST).waitFor(SOON)
          assert.equal(await voteButton(p, FIRST).count(), 0)
        }
      }),
    ))

  test('without the vote in the database, a round ends on the list, and the app stops asking', () =>
    withGroup(['Sam'], async ({ host, everyone }) => {
      const asked = new Map(everyone.map((p) => [p, 0]))
      for (const p of everyone) {
        await p.route('**/rpc/open_place_vote', (route) => {
          if (route.request().method() !== 'POST') return route.fallback()
          asked.set(p, asked.get(p) + 1)
          const body = { code: 'PGRST202', message: 'Could not find the function', details: null, hint: null }
          return route.fulfill({ status: 404, json: body, headers: { 'access-control-allow-origin': '*' } })
        })
      }
      await pickCuisine(host)
      await saveList(host, LIST)
      for (const p of everyone) {
        await p.getByText(FIRST).waitFor(SOON)
        assert.deepEqual(await namesOn(p), namesOf(LIST))
        assert.equal(await voteButton(p, FIRST).count(), 0)
        await unlock(p) // which makes a phone look at everything again
        await p.waitForTimeout(1000)
        assert.equal(asked.get(p), 1)
      }
    }))
})
