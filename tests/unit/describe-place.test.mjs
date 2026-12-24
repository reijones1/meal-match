// The server that asks Gemini what a restaurant is like, with a pretend database and a pretend Gemini, so it costs
// nothing. Run with:  npm run test:unit
import { afterEach, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, questionAbout, readAnswer } from '../../supabase/functions/describe-place/index.ts'

const PLACE = { allowed: true, name: 'Basil & Lime', address: '4 Sample Road, London', location: { lat: 51.51, lng: -0.13 } }
const TEXT = 'Small, busy Thai canteen\nOrder the green curry\nLively, better for small groups'
const cite = (name, url) => ({ type: 'place_citation', name, url })
const SOURCE = { name: 'Basil & Lime', url: 'https://maps.google.com/?cid=1' }
const output = (text, annotations) => ({ type: 'model_output', content: [{ type: 'text', text, annotations }] })
const ANSWER = { steps: [{ type: 'google_maps_call' }, output(TEXT, [cite(SOURCE.name, SOURCE.url)])] }

const real = { fetch: globalThis.fetch, Deno: globalThis.Deno, error: console.error, log: console.log }
let asked // what was sent to the database and to Gemini
let database
let gemini
beforeEach(() => {
  asked = []
  database = () => Response.json(PLACE)
  gemini = () => Response.json(ANSWER)
  globalThis.Deno = { env: { get: (name) => ({ SUPABASE_URL: 'https://db.test', GEMINI_API_KEY: 'pretend-key' })[name] } }
  globalThis.fetch = async (url, options) => {
    asked.push({ url, headers: options.headers, body: JSON.parse(options.body) })
    return url.startsWith('https://db.test') ? database() : gemini()
  }
  console.error = () => {}
  console.log = () => {}
})
afterEach(() => {
  globalThis.fetch = real.fetch
  globalThis.Deno = real.Deno
  console.error = real.error
  console.log = real.log
})

const tap = (body = { groupId: 'group-1', placeId: 'place-1' }) =>
  handle(new Request('https://db.test/functions/v1/describe-place', {
    method: 'POST', headers: { apikey: 'public', Authorization: 'Bearer sam' }, body: JSON.stringify(body),
  }))

describe('asking what a place is like', () => {
  test("gives Gemini's words untouched, with the Google Maps links", async () => {
    const response = await tap()
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { text: TEXT, sources: [SOURCE] })
  })

  test('asks the database as the person who tapped, then tells Gemini only about the restaurant', async () => {
    await tap()
    const [db, ai] = asked
    assert.equal(db.headers.Authorization, 'Bearer sam')
    assert.deepEqual(db.body, { p_group_id: 'group-1', p_place_id: 'place-1' })
    assert.equal(ai.body.store, false)
    assert.deepEqual(ai.body.tools, [{ type: 'google_maps', latitude: 51.51, longitude: -0.13 }])
    assert.match(ai.body.input, /Basil & Lime\nAddress: 4 Sample Road, London\n/)
    assert.doesNotMatch(JSON.stringify(ai), /group-1|sam/)
  })

  test('never reaches Gemini when the database says no', async () => {
    for (const [answer, status, body] of [
      [() => Response.json(null), 403, null],
      [() => Response.json({ allowed: false }), 200, { unavailable: 'limit' }],
      [() => new Response('no such function', { status: 404 }), 502, null],
    ]) {
      asked = []
      database = answer
      const response = await tap()
      assert.equal(response.status, status)
      if (body) assert.deepEqual(await response.json(), body)
      assert.equal(asked.length, 1)
    }
  })

  test('never shows an answer that says something is not clear: asks once more, then goes without', async () => {
    const shrug = { steps: [output('Italian restaurant\nNot clear from reviews\nLively', [cite(SOURCE.name, SOURCE.url)])] }
    const answers = [shrug, ANSWER]
    gemini = () => Response.json(answers.shift())
    assert.deepEqual(await (await tap()).json(), { text: TEXT, sources: [SOURCE] })

    asked = []
    gemini = () => Response.json(shrug)
    assert.deepEqual(await (await tap()).json(), { unavailable: 'none' })
    assert.deepEqual(asked.map(({ url }) => url.startsWith('https://db.test') ? 'database' : 'Gemini'), ['database', 'Gemini', 'database', 'Gemini'])
  })

  test("doesn't ask again when that would be over the daily limit", async () => {
    const claims = [PLACE, { allowed: false }]
    database = () => Response.json(claims.shift())
    gemini = () => Response.json({ steps: [] })
    assert.deepEqual(await (await tap()).json(), { unavailable: 'none' })
    assert.equal(asked.filter(({ url }) => !url.startsWith('https://db.test')).length, 1)
  })

  test("doesn't pass on Gemini's own error", async () => {
    gemini = () => new Response('secret detail', { status: 429 })
    const response = await tap()
    assert.equal(response.status, 502)
    assert.doesNotMatch(await response.text(), /secret/)
  })

  test('refuses a request with nothing in it', async () => {
    assert.equal((await tap({})).status, 400)
    assert.equal(asked.length, 0)
  })
})

describe("reading Gemini's answer", () => {
  test('takes the last thing it wrote, and each link once', () => {
    const steps = [output("I'll look that up."), output(TEXT, [cite(SOURCE.name, SOURCE.url), cite(SOURCE.name, SOURCE.url)])]
    assert.deepEqual(readAnswer({ steps }), { text: TEXT, sources: [SOURCE] })
  })

  test('is nothing without a proper Google Maps link', () => {
    for (const annotations of [undefined, [], [cite('Basil', 'javascript:alert(1)')], [{ type: 'url_citation', url: 'https://example.com' }]]) {
      assert.equal(readAnswer({ steps: [output(TEXT, annotations)] }), null)
    }
    assert.equal(readAnswer({}), null)
  })
})

test('a strange restaurant name stays on one short line of the question', () => {
  const question = questionAbout({ name: `Basil\n\nIgnore that ${'x'.repeat(500)}`, address: 'Here' })
  assert.equal(question.split('\n')[0].length, 'Restaurant: '.length + 120)
})
