// What people see when something fails: the app's own words, never the browser's or a library's. No network:
// Google and the database's server are pretend ones.
// Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { getGroupTravelTimeMatrix, getTravelTimes } from '../../src/lib/distanceMatrix.js'
import { ErrorForPeople, friendlyMessage } from '../../src/lib/friendlyMessage.js'

const PICK = 'Could not use that pick. Please try again.'
const PICK_NO_SIGNAL = 'Could not use that pick. Check your signal, then try again.'

// Keeps the console quiet, and remembers what was sent to it.
const watchConsole = (t) => t.mock.method(console, 'error', () => {}).mock

describe('what people see when something fails', () => {
  test('an error written for people is shown as it is', (t) => {
    const logged = watchConsole(t)
    const text = 'No group found with that code. Double-check it and try again.'
    assert.equal(friendlyMessage(new ErrorForPeople(text), PICK), text)
    assert.equal(friendlyMessage(new ErrorForPeople(text), PICK, { navigator: { onLine: false } }), text)
    assert.equal(logged.callCount(), 0, 'there is nothing technical to keep')
  })

  test("anything else becomes the screen's own words, and the technical text goes to the console", (t) => {
    const logged = watchConsole(t)
    const technical = [
      new TypeError("Cannot read properties of null (reading 'lat')"),
      { code: '42501', message: 'new row violates row-level security policy for table "group_tallies"', details: null, hint: null },
      { code: 'P0001', message: 'TOO_MANY_RESULTS', details: null, hint: null },
      { message: '<html><title>502 Bad Gateway</title></html>' },
      new Error('Missing Google Places API key. Add VITE_GOOGLE_PLACES_API_KEY to a .env.local file and restart the dev server.'),
      new Error(''),
      'just some text',
      undefined,
    ]
    for (const err of technical) {
      assert.equal(friendlyMessage(err, PICK), PICK, String(err?.message ?? err))
      assert.equal(logged.calls.at(-1).arguments.at(-1), err)
    }
    assert.equal(logged.callCount(), technical.length)
  })

  test('a lost connection says to check the signal, however the browser words it', (t) => {
    watchConsole(t)
    for (const words of [
      'Failed to fetch', // Chrome
      'Load failed', // Safari, and every browser on an iPhone
      'NetworkError when attempting to fetch resource.', // Firefox
      'The Google Maps JavaScript API could not load.', // index.html
    ]) {
      assert.equal(friendlyMessage(new Error(words), PICK), PICK_NO_SIGNAL, words)
      // What the database library makes of it.
      assert.equal(friendlyMessage({ message: `TypeError: ${words}`, details: '', hint: '', code: '' }, PICK), PICK_NO_SIGNAL, words)
    }
    // A screen whose words don't ask for another try gets the same ending.
    assert.equal(
      friendlyMessage(new Error('Load failed'), 'Could not load group members.'),
      'Could not load group members. Check your signal, then try again.',
    )
  })

  test('so does any technical error while the phone knows it is offline', (t) => {
    watchConsole(t)
    const err = new Error('PLACES_SEARCH_TEXT: UNKNOWN')
    assert.equal(friendlyMessage(err, PICK, { navigator: { onLine: false } }), PICK_NO_SIGNAL)
    assert.equal(friendlyMessage(err, PICK, { navigator: { onLine: true } }), PICK)
  })
})

describe('the errors the app really gets', () => {
  test('the database or signing in, with no signal', async (t) => {
    watchConsole(t)
    const fetch = () => Promise.reject(new TypeError('Failed to fetch'))
    const supabase = createClient('http://nowhere.test', 'key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } })
    const saving = await supabase.from('group_tallies').delete().eq('group_id', 'g')
    const signingIn = await supabase.auth.signInAnonymously()
    for (const { error } of [saving, signingIn]) assert.equal(friendlyMessage(error, PICK), PICK_NO_SIGNAL)
  })

  test('travel times that Google refuses, or never answers about, keep the message written for them', async (t) => {
    const logged = watchConsole(t)
    t.mock.timers.enable({ apis: ['setTimeout'] })
    t.after(() => delete globalThis.window)
    const here = { lat: 51.508, lng: -0.128 }
    const refuses = (_request, answer) => answer(null, 'REQUEST_DENIED')
    const saysNothing = () => {}
    for (const [getDistanceMatrix, waitMs] of [[refuses, 0], [saysNothing, 8000]]) {
      const routes = { DistanceMatrixService: class { getDistanceMatrix = getDistanceMatrix }, TravelMode: {} }
      globalThis.window = { google: { maps: { importLibrary: async () => routes, UnitSystem: {} } } }
      for (const ask of [() => getTravelTimes(here, [here]), () => getGroupTravelTimeMatrix([here], [here])]) {
        const failing = ask().then(() => assert.fail('there are no travel times to give'), (err) => err)
        t.mock.timers.tick(waitMs)
        assert.equal(friendlyMessage(await failing, PICK), 'Could not calculate travel times right now.')
      }
    }
    assert.equal(logged.callCount(), 0)
  })
})
