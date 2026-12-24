// The vote on a restaurant: what the screen says, what goes to the chat, and where the small map points. The
// voting itself happens in the database (tests/e2e/place-vote.test.mjs, scripts/db-attack.mjs). No database here.
// Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { viewOf } from '../../src/lib/mapView.js'
import { describePlaceVote, placeMessage, sendPlace } from '../../src/lib/placeVote.js'
import { describeRestaurant } from '../../src/lib/restaurantFacts.js'

const [BASIL, MANGO, CHILLI] = ['Basil & Lime', 'Mango Tree Kitchen', 'Chilli Garden'].map((name, i) => ({ id: `place-${i + 1}`, name }))
const vote = (changes) => ({ places: [BASIL, MANGO, CHILLI], voted: 0, total: 3, myPlace: null, chosen: null, wasTie: false, ...changes })

describe('the line under the headline', () => {
  test('counts the votes, and only ever names your own', () => {
    assert.equal(describePlaceVote(vote()), 'Pick where to go. 0 of 3 have voted.')
    assert.equal(describePlaceVote(vote({ voted: 1 })), 'Pick where to go. 1 of 3 have voted.')
    assert.equal(describePlaceVote(vote({ voted: 2, myPlace: MANGO })), 'You voted for Mango Tree Kitchen. 2 of 3 have voted.')
  })

  test('says so when the places have changed, until you have voted again', () => {
    const again = { startedAgain: true }
    assert.equal(describePlaceVote(vote(), again), 'Here are some new places. Pick where to go. 0 of 3 have voted.')
    assert.equal(describePlaceVote(vote({ voted: 1, myPlace: BASIL }), again), 'You voted for Basil & Lime. 1 of 3 have voted.')
  })

  test('says how the place was chosen', () => {
    const chosen = { chosen: MANGO, myPlace: BASIL }
    assert.equal(describePlaceVote(vote({ ...chosen, voted: 3 })), "Everyone's voted. This is the place.")
    assert.equal(describePlaceVote(vote({ ...chosen, voted: 2 })), 'It had the most votes. This is the place.')
    assert.equal(describePlaceVote(vote({ ...chosen, voted: 2, total: 2, wasTie: true })), 'It was a tie, so this is the one higher on the list.')
  })

  test('decided before anyone voted: the top of the list', () => {
    assert.equal(describePlaceVote(vote({ chosen: BASIL, wasTie: true })), 'Nobody voted, so this is the one at the top of the list.')
    // The only one who had voted has left since. Their vote still decided it.
    assert.equal(describePlaceVote(vote({ chosen: CHILLI, total: 2 })), 'It had the most votes. This is the place.')
  })
})

describe('tapping "Send to the chat"', () => {
  const LINK = 'https://www.google.com/maps/search/?api=1&query=Basil+%26+Lime&query_place_id=place-1'
  // A browser that notes down what it was handed.
  function browser({ touch }) {
    const handed = { shared: [], copied: [] }
    const navigator = {
      share: async (message) => void handed.shared.push(message),
      clipboard: { writeText: async (text) => void handed.copied.push(text) },
    }
    return { handed, navigator, matchMedia: () => ({ matches: touch }) }
  }

  test('sends the name and its Google Maps page from a phone, and nothing about the group', async () => {
    const phone = browser({ touch: true })
    assert.equal(await sendPlace({ ...BASIL, minMinutes: 9, maxMinutes: 14 }, phone), 'shared')
    assert.deepEqual(phone.handed, { shared: [{ text: 'Basil & Lime', url: LINK }], copied: [] })
  })

  test('copies the same two things on a computer', async () => {
    const computer = browser({ touch: false })
    assert.equal(await sendPlace(BASIL, computer), 'copied')
    assert.deepEqual(computer.handed, { shared: [], copied: [`Basil & Lime\n${LINK}`] })
    assert.equal(placeMessage(BASIL), `Basil & Lime\n${LINK}`, 'what is shown if it cannot be copied')
  })
})

describe('where the small map points', () => {
  const PADDING = { top: 44, right: 64, bottom: 28, left: 64 }
  const LONDON = { lat: 51.508, lng: -0.128 }
  const around = (spread) => [LONDON, { lat: 51.508 + spread, lng: -0.128 - spread / 2 }, { lat: 51.508 - spread / 3, lng: -0.128 + spread }]

  // Where a point lands on the map, in pixels from its top left corner, by Google's own published formula.
  function pixel({ lat, lng }, { center, zoom }, { width, height }) {
    const world = (p) => {
      const sin = Math.sin((p.lat * Math.PI) / 180)
      return { x: 256 * (0.5 + p.lng / 360), y: 256 * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) }
    }
    const [at, middle] = [world({ lat, lng }), world(center)]
    return { x: width / 2 + (at.x - middle.x) * 2 ** zoom, y: height / 2 + (at.y - middle.y) * 2 ** zoom }
  }
  const fits = (points, view, size) =>
    points.every((point) => {
      const { x, y } = pixel(point, view, size)
      const slack = 0.01 // rounding
      return x >= PADDING.left - slack && x <= size.width - PADDING.right + slack && y >= PADDING.top - slack && y <= size.height - PADDING.bottom + slack
    })

  test('every place is on it, clear of the edges, and it is as close as it can be', () => {
    for (const size of [{ width: 390, height: 186 }, { width: 320, height: 150 }, { width: 356, height: 218 }]) {
      for (const spread of [0.002, 0.01, 0.05, 0.4]) {
        const points = around(spread)
        const view = viewOf(points, size, { padding: PADDING, maxZoom: 16 })
        const where = `${size.width}x${size.height}, ${spread} degrees apart`
        assert.equal(view.zoom, Math.round(view.zoom), `whole zoom levels only: ${where}`)
        assert.ok(fits(points, view, size), `all on the map: ${where}`)
        assert.ok(view.zoom === 16 || !fits(points, { ...view, zoom: view.zoom + 1 }, size), `one closer would not fit: ${where}`)
      }
    }
  })

  test('places next door to each other do not fill it with one street', () => {
    const size = { width: 390, height: 186 }
    const oneSpot = viewOf([LONDON, LONDON], size, { padding: PADDING, maxZoom: 16 })
    assert.equal(oneSpot.zoom, 16)
    assert.ok(fits([LONDON], oneSpot, size))
  })
})

describe('the facts under a place', () => {
  const place = { minMinutes: 9, maxMinutes: 14, durationText: '12 min', distanceMiles: 0.4, priceLevel: 'MODERATE', rating: 4.6, reviewCount: 812 }
  const facts = (changes, options) => describeRestaurant({ ...place, ...changes }, { travelMode: 'WALKING', ...options })

  test('in a group: how long it takes, how, and for how many of them', () => {
    const inGroup = { groupMode: true }
    assert.deepEqual(facts({ timedPeople: 3 }, inGroup), { travelAndPrice: '9–14 min walk for 3 of you · ££', ratingAndHours: 'Rated 4.6 (812)' })
    assert.equal(facts({ minMinutes: 9, maxMinutes: 9, timedPeople: 1 }, inGroup).travelAndPrice, '9 min walk for one of you · ££')
    assert.equal(facts({ timedPeople: 0 }, inGroup).travelAndPrice, '9–14 min walk from the middle of the search · ££')
    assert.equal(facts({}, inGroup).travelAndPrice, '9–14 min walk for the group · ££', 'a list saved by an older version')
  })

  test("in a group: this phone's own distance comes first, if it knows where it is", () => {
    const options = { groupMode: true, origin: { lat: 51.508, lng: -0.128 } }
    const location = { lat: 51.5142, lng: -0.1187 }
    assert.equal(facts({ timedPeople: 3, location }, options).travelAndPrice, '0.6 mi from you · 9–14 min walk for 3 of you · ££')
    assert.equal(facts({ location }, { origin: options.origin }).travelAndPrice, '12 min walk · ££', 'not on your own')
  })

  test('on your own: how long it takes you', () => {
    assert.equal(facts({}).travelAndPrice, '12 min walk · ££')
    assert.equal(facts({}, { travelMode: 'TRANSIT' }).travelAndPrice, '12 min by transit · ££')
    assert.equal(facts({}, { travelMode: 'DRIVING' }).travelAndPrice, '12 min drive · ££')
  })

  test('copes with what is not known', () => {
    const noTime = { minMinutes: null, maxMinutes: null, durationText: null }
    assert.equal(facts(noTime, { groupMode: true }).travelAndPrice, '0.4 mi · ££')
    assert.equal(facts(noTime, { groupMode: true, travelMode: 'TRANSIT' }).travelAndPrice, 'Transit not available · ££')
    assert.deepEqual(facts({ priceLevel: null, rating: null }), { travelAndPrice: '12 min walk · Price not available', ratingAndHours: '' })
    assert.equal(facts({ reviewCount: null }).ratingAndHours, 'Rated 4.6')
  })
})
