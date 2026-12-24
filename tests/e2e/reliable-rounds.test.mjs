// A round must survive ordinary life: bad signal, locked phones, a refresh, someone closing their tab.
// Run with:  E2E_DEV_DB=yes npm run test:e2e
// The refresh tests need supabase/migrations/20261222000001_refresh_and_return.sql on the dev
// database. Without it a refresh still means leaving, so they are skipped, and say so.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { closeTab, createGroup, headline, joinGroup, launch, lobbyOf, MOOD, newPerson, refresh, requireDevDatabase, startSwiping, swipeAll, swipeStepOne } from './helpers.mjs'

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

const card = (page) => page.locator('.card-stack > .card:not(.card-peek)')

const nameOnCard = (page) => card(page).locator('h2').textContent()

// Passes on some cards, and waits until each vote is saved. (Refreshing in the split second before that
// brings the card back, to be voted on again.)
async function pass(page, times) {
  for (let i = 0; i < times; i += 1) {
    const name = await nameOnCard(page)
    // The latest swipe is held on the phone so it can be undone, and saved by the next one (see useGroupSwipe).
    const held = await page.evaluate(() => sessionStorage.getItem('mealmatch-last-swipe') !== null)
    const saved = held && page.waitForResponse((r) => r.url().includes('/rest/v1/swipes') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Pass', exact: true }).click()
    await page.waitForFunction((prev) => document.querySelector('.card-stack > .card:not(.card-peek) h2')?.textContent !== prev, name)
    await saved
  }
}

// Makes the first `times` requests of one kind fail, as if the signal had dropped. Returns a counter.
async function failFirst(page, method, table, times) {
  const seen = { failed: 0 }
  await page.route(`**/rest/v1/${table}*`, (route) => {
    if (route.request().method() !== method || seen.failed >= times) return route.continue()
    seen.failed += 1
    return route.abort('internetdisconnected')
  })
  return seen
}

// Google is blocked in these tests. From here on this page gets a made-up one instead, through the app's own
// loader. It finds one place, and counts the searches, because the real one charges for each.
const unblockGoogle = (page) =>
  page.route('https://maps.googleapis.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: `(${madeUpGoogle})()` }))

function madeUpGoogle() {
  const { maps } = window.google
  const place = { id: 'made-up', displayName: 'Made-up Place', location: { lat: () => 51.508, lng: () => -0.128 } }
  const tenMinutes = { status: 'OK', duration: { value: 600, text: '10 mins' } }
  const libraries = {
    places: {
      Place: {
        async searchByText() {
          window.searches = (window.searches ?? 0) + 1
          return { places: [place] }
        },
      },
    },
    routes: {
      TravelMode: {},
      DistanceMatrixService: class {
        getDistanceMatrix({ origins }, answer) {
          answer({ rows: origins.map(() => ({ elements: [tenMinutes] })) }, 'OK')
        }
      },
    },
  }
  maps.UnitSystem = {}
  maps.importLibrary = async (name) => libraries[name] ?? Promise.reject(new Error(`No made-up ${name}`))
  maps.__ib__() // tells the loader it's ready
}

describe('bad signal', () => {
  test('a vote that fails to save is tried again, so nobody is left waiting', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      const votes = await failFirst(guests[0], 'POST', 'swipes', 3)
      await swipeStepOne(everyone)
      assert.equal(votes.failed, 3)
      for (const p of everyone) await p.getByText(`You're all in the mood for: ${MOOD}`).waitFor()
    }))

  test('votes made with no signal at all are saved when it comes back', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const [guest] = guests
      const everyone = [host, guest]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeAll(host, [MOOD])
      await pass(guest, 1)
      await guest.context().setOffline(true)
      await swipeAll(guest, [MOOD])
      await guest.getByText('Your last votes are still saving. Check your signal…').waitFor()
      await host.getByText('Waiting for 1 more person to finish…').waitFor()
      await guest.context().setOffline(false)
      for (const p of everyone) await p.getByText('Step 2 of 2').waitFor(RESULT)
    }))

  test('someone who gets no live updates still starts, moves on and finishes with everyone else', () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      const guest = await newPerson(browser)
      const everyone = [host, guest]
      opened.push(...everyone)
      const code = await createGroup(host, 'Alex')
      // Their live connection opens but nothing ever comes through it.
      await guest.routeWebSocket(/\/realtime\//, () => {})
      await refresh(guest)
      await joinGroup(guest, 'Sam', code)
      await host.locator('.member-list li').nth(1).waitFor()

      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all(everyone.map((p) => swipeAll(p, [A])))
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  test("something that fails in the lobby is explained in the app's words, not the browser's", () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      opened.push(host)
      const logged = []
      host.on('console', (m) => logged.push(m.text()))
      await createGroup(host, 'Alex')
      const saves = await failFirst(host, 'DELETE', 'group_tallies', 1)
      await host.getByRole('button', { name: 'Start swiping' }).click()
      assert.equal(await host.locator('.form-error').textContent(), 'Could not start the swipe session. Check your signal, then try again.')
      assert.equal(saves.failed, 1)
      await startSwiping(host, [host]) // trying again works
      // What the browser said, in Chrome's words or Safari's, is only for the console.
      assert.match(logged.join('\n'), /Could not start.*TypeError: (Failed to fetch|Load failed)/)
    }))
})

describe('steps that only the host can save', () => {
  test("if step 2 can't be started, the host is told, and trying again still has everyone's votes", () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      const saves = await failFirst(host, 'PATCH', 'groups', Infinity)
      await Promise.all(everyone.map((p) => swipeAll(p, [MOOD])))
      await host.getByText("Couldn't pick the cuisines. Check your signal, then try again.").waitFor(RESULT)
      await guests[0].getByText("Choosing what's on the menu…").waitFor()
      assert.equal(await guests[0].getByRole('button', { name: 'Try again' }).count(), 0, 'only the host can try again')
      assert.ok(saves.failed >= 3, `tried ${saves.failed} times before saying so`)

      await host.unroute('**/rest/v1/groups*')
      await host.getByRole('button', { name: 'Try again' }).click()
      for (const p of everyone) await p.getByText(`You're all in the mood for: ${MOOD}`).waitFor(RESULT)
    }))

  test('the result is saved even if the first tries fail', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      const saves = await failFirst(host, 'POST', 'group_tallies', 2)
      await Promise.all(everyone.map((p) => swipeAll(p, [A])))
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
      assert.equal(saves.failed, 2)
    }))

  test('if the restaurant search fails, the host can try again, and everyone gets the list', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)
      await Promise.all(everyone.map((p) => swipeAll(p, [A])))
      const problem = host.getByText('Could not find restaurants for the group. Check your signal, then try again.')
      await problem.waitFor(RESULT)
      await headline(guests[0], `${A} it is.`).waitFor(RESULT)
      assert.equal(await guests[0].getByRole('button', { name: 'Try again' }).count(), 0, 'only the host can try again')

      await unblockGoogle(host)
      await host.getByRole('button', { name: 'Try again' }).click()
      for (const p of everyone) await p.getByText('Made-up Place').first().waitFor(RESULT)
      assert.equal(await problem.count(), 0)
      assert.equal(await host.evaluate(() => window.searches), 1, 'one tap is one search')
    }))
})

describe('refreshing and leaving', () => {
  // Whether the database can tell a refresh from someone leaving: the app asks as soon as it is in a group.
  let canReturn
  before(async () => {
    const page = await newPerson(browser)
    const asked = page.waitForResponse((r) => r.url().endsWith('/rpc/member_check_in') && r.request().method() === 'POST')
    await createGroup(page, 'Alex')
    canReturn = (await asked).ok()
    await page.context().close()
  })
  const needsMigration = (t) => {
    if (!canReturn) t.skip('needs 20261222000001_refresh_and_return.sql on this database')
    return !canReturn
  }

  test('someone who refreshes in the middle of a round carries on from the same card', (t) => {
    if (needsMigration(t)) return undefined
    return withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      // Two cards into step 1, everyone refreshes: the guest, and the host whose app starts step 2.
      await Promise.all(everyone.map((p) => pass(p, 2)))
      const before = await Promise.all(everyone.map(nameOnCard))
      await Promise.all(everyone.map(refresh))
      for (const p of everyone) {
        await p.getByText('Step 1 of 2').waitFor()
        await p.getByText('3 of 6').waitFor()
      }
      assert.deepEqual(await Promise.all(everyone.map(nameOnCard)), before)
      await swipeStepOne(everyone, [])
      // And again in step 2, one at a time.
      for (const p of everyone) {
        await pass(p, 1)
        const name = await nameOnCard(p)
        await refresh(p)
        await p.getByText('Step 2 of 2').waitFor()
        assert.equal(await nameOnCard(p), name)
      }
      await Promise.all(everyone.map((p) => swipeAll(p, [])))
      for (const p of everyone) await headline(p, 'Nothing got a yes.').waitFor(RESULT)
      // On the results too.
      await refresh(guests[0])
      await headline(guests[0], 'Nothing got a yes.').waitFor()
    })
  })

  test('refreshing in the lobby keeps your place, and the host stays host', (t) => {
    if (needsMigration(t)) return undefined
    return withPeople(async (opened) => {
      const { host, guests, code } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await Promise.all(everyone.map(refresh))
      for (const p of everyone) await p.locator('.member-list li').nth(1).waitFor()
      assert.equal((await host.locator('.room-code-display').textContent()).trim(), code)
      await startSwiping(host, everyone)
    })
  })

  test('refreshing the moment you join keeps your place too', (t) => {
    if (needsMigration(t)) return undefined
    return withPeople(async (opened) => {
      const host = await newPerson(browser)
      const code = await createGroup(host, 'Alex')
      const guest = await newPerson(browser)
      opened.push(host, guest)
      // Holds back the answer to the app's first check-in, so the refresh always comes before it.
      await guest.addInitScript(() => {
        const realFetch = window.fetch
        window.fetch = async (...args) => {
          const answer = await realFetch(...args)
          if (String(args[0]?.url ?? args[0]).includes('member_check_in')) await new Promise((r) => setTimeout(r, 1500))
          return answer
        }
      })
      await refresh(guest)
      await joinGroup(guest, 'Sam', code)
      await guest.locator('.member-list').waitFor()
      await refresh(guest)
      for (const p of [host, guest]) await p.locator('.member-list li').nth(1).waitFor()
      await startSwiping(host, [host, guest])
    })
  })

  test("closing your tab doesn't leave the others waiting, and someone takes over from a host who goes", () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam', 'Jordan'])
      opened.push(host, ...guests)
      await startSwiping(host, [host, ...guests])
      await pass(host, 1)
      await closeTab(host)
      await swipeStepOne(guests)
      await Promise.all(guests.map((p) => swipeAll(p, [A])))
      for (const p of guests) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  test('leaving with the button and then refreshing stays on the home page', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      opened.push(host, ...guests)
      await guests[0].getByRole('button', { name: /leave/i }).first().click()
      await guests[0].getByRole('button', { name: 'Start a group' }).waitFor()
      await refresh(guests[0])
      await guests[0].getByRole('button', { name: 'Start a group' }).waitFor()
    }))
})

describe('playing again', () => {
  async function playRound(host, everyone, winner) {
    await startSwiping(host, everyone)
    await swipeStepOne(everyone)
    await Promise.all(everyone.map((p) => swipeAll(p, [winner])))
    for (const p of everyone) await headline(p, `${winner} it is.`).waitFor(RESULT)
  }

  test('someone back in the lobby before the host waits there, and the next round starts and ends for everyone', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      const [guest] = guests
      opened.push(...everyone)
      await playRound(host, everyone, A)

      // The last round and its winner are still there until the host starts again. The lobby checks
      // for itself every few seconds, and must not take them for something new.
      await guest.getByRole('button', { name: 'Play again' }).click()
      await guest.locator('.member-list').waitFor()
      await guest.waitForTimeout(7000)
      assert.equal(await guest.locator('.member-list').count(), 1, 'the guest is still in the lobby')

      await host.getByRole('button', { name: 'Play again' }).click()
      await host.locator('.member-list li').nth(1).waitFor()
      await playRound(host, everyone, B)
    }))

  test('back in the lobby, the host picking a past winner takes everyone straight to the result', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      const remembered = host.waitForResponse((r) => r.url().includes('/rest/v1/session_results') && r.request().method() === 'POST', RESULT)
      await playRound(host, everyone, A)
      await remembered
      for (const p of everyone) await p.getByRole('button', { name: 'Play again' }).click()
      await host.locator('.member-list li').nth(1).waitFor()
      await host.getByRole('button', { name: new RegExp(A) }).click()
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor()
    }))

  test("picking a past winner of another cuisine doesn't show the last round's restaurants under its name", () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)

      // Google is blocked, so this saves what the host's app would have found for this round, and an earlier
      // win for the other cuisine. It has to wait for step 2, because starting that clears any saved list.
      // One place, because two or more go to a vote before anyone sees the list.
      const oldPlaces = ['Made-up Place']
      await host.evaluate(
        async ([cuisine, names, pastWinner]) => {
          const { supabase } = await import('/src/lib/supabase.js')
          const { recordSessionResult } = await import('/src/lib/sessionResults.js')
          const { readSession } = await import('/src/lib/savedSession.js')
          const groupId = readSession().group.id
          const { error } = await supabase.from('group_restaurant_results').insert({
            group_id: groupId,
            cuisine_name: cuisine,
            search_center: { lat: 51.508, lng: -0.128 },
            restaurants: names.map((name, i) => ({ id: `made-up-${i}`, name, durationText: '10 min' })),
          })
          if (error) throw new Error(error.message)
          await recordSessionResult(groupId, pastWinner)
        },
        [A, oldPlaces, B],
      )
      const oldPlacesOn = async (page) => {
        const text = await page.locator('body').innerText()
        return oldPlaces.filter((name) => text.includes(name))
      }
      // The line above the list, which is there once a phone has looked for a saved one.
      const looked = (page) => page.getByText('Near your group').waitFor()

      await Promise.all(everyone.map((p) => swipeAll(p, [A])))
      for (const p of everyone) {
        await headline(p, `${A} it is.`).waitFor(RESULT)
        await p.getByText(oldPlaces[0]).waitFor() // the first round shows its own list
      }

      for (const p of everyone) await p.getByRole('button', { name: 'Play again' }).click()
      await host.locator('.member-list li').nth(1).waitFor()
      await host.getByRole('button', { name: new RegExp(B) }).click()
      for (const p of everyone) {
        await headline(p, `${B} it is.`).waitFor()
        await looked(p)
      }
      await host.waitForTimeout(2000) // a list shows a moment after that, once it's known there's no vote on it
      assert.deepEqual(await Promise.all(everyone.map(oldPlacesOn)), [[], []], "nobody sees the last round's places")
      const saved = await host.evaluate(async () => {
        const { fetchGroupRestaurantResults } = await import('/src/lib/groupRestaurantResults.js')
        const { readSession } = await import('/src/lib/savedSession.js')
        return fetchGroupRestaurantResults(readSession().group.id)
      })
      assert.equal(saved, null, "the last round's list is gone from the database")
    }))

  test("late news about the last round doesn't pull anyone out of the lobby", () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      const [guest] = guests
      opened.push(host, guest)
      const saving = host.waitForResponse((r) => r.url().includes('/rest/v1/group_tallies') && r.request().method() === 'POST', RESULT)
      await playRound(host, [host, guest], A)
      const saved = await saving

      // Back in the lobby, the guest's phone hasn't managed to look up where the group is yet.
      let lookUp
      const allowed = new Promise((resolve) => (lookUp = resolve))
      await guest.route(/\/rest\/v1\/groups\?/, (route) => allowed.then(() => route.continue()))
      const listening = guest.waitForEvent('console', (m) => m.text().includes('groups subscription status: SUBSCRIBED'))
      await guest.getByRole('button', { name: 'Play again' }).click()
      await listening
      await guest.waitForTimeout(3000) // "subscribed" comes a moment before live updates really do

      // As the host: saving the same result again sends the same message as the first time, and changing
      // the search area updates the group, as starting a round does.
      const { apikey, authorization } = await saved.request().allHeaders()
      const result = await saved.json()
      const tallies = saved.url().split('?')[0]
      const send = async (method, url, data) => {
        const answer = await host.request.fetch(url, { method, headers: { apikey, authorization }, data })
        assert.ok(answer.ok(), `${method}: ${answer.status()}`)
      }
      const saveAgain = async () => {
        await send('DELETE', `${tallies}?group_id=eq.${result.group_id}`)
        await send('POST', tallies, result)
      }
      const changeArea = () => send('PATCH', `${tallies.replace('group_tallies', 'groups')}?id=eq.${result.group_id}`, { radius_miles: 2 })

      const staysPut = async (message, sendNews) => {
        const heard = guest.waitForEvent('console', { predicate: (m) => m.text().startsWith(`[realtime] ${message} received`), timeout: 20_000 })
        await sendNews()
        await heard
        await guest.waitForTimeout(500)
        assert.equal(await guest.locator('.member-list').count(), 1, `the guest is still in the lobby after a late ${message}`)
      }
      await staysPut('group_tallies INSERT', saveAgain)
      await staysPut('groups UPDATE', changeArea)
      lookUp()
      await guest.waitForTimeout(1500)
      await staysPut('groups UPDATE', changeArea)
    }))

  test('someone who loses their signal at the result, and gets it back in the next round, joins that round', () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      const guest = await newPerson(browser)
      const everyone = [host, guest]
      opened.push(...everyone)
      const code = await createGroup(host, 'Alex')
      await guest.routeWebSocket(/\/realtime\//, () => {}) // no live updates either
      await refresh(guest)
      await joinGroup(guest, 'Sam', code)
      await host.locator('.member-list li').nth(1).waitFor()
      await startSwiping(host, everyone)
      await swipeStepOne(everyone)

      // Their signal goes the moment their results screen first asks for the result.
      let signal = 'good'
      await guest.route(/\/rest\/v1\/(groups|group_tallies)\?/, (route) => {
        if (signal === 'good' && route.request().url().includes('group_tallies')) signal = 'gone'
        return signal === 'gone' ? route.abort('internetdisconnected') : route.continue()
      })
      await Promise.all(everyone.map((p) => swipeAll(p, [A])))
      await headline(host, `${A} it is.`).waitFor(RESULT)
      await guest.getByText('Counting the votes…').waitFor()
      await host.getByRole('button', { name: 'Play again' }).click()
      await host.locator('.member-list li').nth(1).waitFor()
      await startSwiping(host, [host])
      assert.equal(signal, 'gone')

      signal = 'back'
      await guest.getByText('Step 1 of 2').waitFor()
      await swipeStepOne(everyone)
    }))
})
