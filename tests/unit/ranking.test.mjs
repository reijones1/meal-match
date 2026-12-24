// The order restaurants come in, and the host's Best / Cheapest switch. Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { priceRank } from '../../src/lib/priceLevel.js'
import { bestAndCheapest, canOrderByPrice, orderOf, putInOrder, sortByCheapest } from '../../src/lib/ranking.js'

const pounds = (units) => ({ currencyCode: 'GBP', units })
const range = (start, end) => ({ startPrice: pounds(start), endPrice: end && pounds(end) })
const place = (id, bestScore, priceLevel = null, more = {}) => ({ id, bestScore, priceLevel, rating: 4, ...more })
const ids = (places) => places.map((p) => p.id).join('')

describe('cheapest first', () => {
  test('a price range counts when there is no price level', () => {
    const level = (more) => Math.floor(priceRank(more) / 1000)
    assert.equal(level({ priceRange: range(10, 20) }), 1)
    assert.equal(level({ priceRange: range(20, 30) }), 2)
    assert.equal(level({ priceRange: range(30, 60) }), 3)
    assert.equal(level({ priceRange: range(100) }), 4)
    assert.equal(level({ priceLevel: 'MODERATE', priceRange: range(1, 10) }), 2) // the one that is shown
    assert.equal(priceRank({ priceLevel: null, priceRange: null }), null)
  })

  test('£1–10 comes before a better rated £10–20, though both are a £', () => {
    const places = [place('a', 1, 'INEXPENSIVE', { rating: 4.9, priceRange: range(10, 20) }), place('b', 1, 'INEXPENSIVE', { priceRange: range(1, 10) })]
    assert.equal(ids(sortByCheapest(places)), 'ba')
  })

  test('the better rated first at the same price, and no price last', () => {
    const places = [place('a', 1), place('b', 1, 'MODERATE'), place('c', 1, 'INEXPENSIVE'), place('d', 1, 'INEXPENSIVE', { rating: 5 }), place('e', 1, null, { priceRange: range(10, 20) })]
    assert.equal(ids(sortByCheapest(places)), 'dceba')
  })
})

describe("the group's list", () => {
  test('keeps the three cheapest, however far down they are', () => {
    const places = [place('a', 0.9, 'EXPENSIVE'), place('b', 0.8, 'INEXPENSIVE'), place('c', 0.7, 'MODERATE'), place('d', 0.6), place('e', 0.5, 'INEXPENSIVE'), place('f', 0.4, 'INEXPENSIVE')]
    assert.equal(ids(bestAndCheapest(places, 2)), 'abef')
    assert.equal(ids(bestAndCheapest(places, 10)), 'abcdef')
  })

  test('never adds a place just because it has no price', () => {
    assert.equal(ids(bestAndCheapest([place('a', 0.9), place('b', 0.8), place('c', 0.7)], 2)), 'ab')
  })
})

describe('the Best / Cheapest switch', () => {
  const list = [place('a', 0.9, 'EXPENSIVE'), place('b', 0.8, 'MODERATE'), place('c', 0.1, 'INEXPENSIVE'), place('d', 0.95)]

  test('puts the cheapest first, says so, and goes back to exactly how it was', () => {
    const cheapest = putInOrder(list, 'cheapest')
    assert.equal(ids(cheapest), 'cbad')
    assert.equal(orderOf(cheapest), 'cheapest')
    const best = putInOrder(cheapest, 'best')
    assert.deepEqual(best, list)
    assert.equal(orderOf(best), 'best')
    assert.equal(orderOf(undefined), 'best')
  })

  test('places added by "Show more" meanwhile stay after the others', () => {
    assert.equal(ids(putInOrder([...putInOrder(list, 'cheapest'), place('e', 1)], 'best')), 'abcde')
  })

  test('is only offered when it could change something', () => {
    assert.equal(canOrderByPrice(list), true)
    assert.equal(canOrderByPrice(list.slice(0, 3)), false)
    assert.equal(canOrderByPrice(['a', 'b', 'c', 'd'].map((id) => place(id, 1))), false)
  })
})
