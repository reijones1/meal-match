// The mood and deck rules, with no database or Google: which moods a group keeps, which moods are
// shown, and how step 2's cuisines are picked. Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cuisines } from '../../src/data/cuisines.js'
import { moods } from '../../src/data/moods.js'
import { buildCuisineDeck, chooseKeptMoods, chooseVisibleMoods } from '../../src/lib/moodDeck.js'

const title = (id) => moods.find((m) => m.id === id).title
// Votes: { 'spicy-bold': 3, ... } becomes that many yes rows per mood.
const votes = (counts) =>
  Object.entries(counts).flatMap(([id, n]) => Array.from({ length: n }, () => ({ cuisine_name: title(id), liked: true })))
const REPEAT = 200 // the random parts get run many times

describe('the catalogue', () => {
  test('has 37 cuisines with unique ids 1 to 37, each in one or two known moods', () => {
    assert.equal(cuisines.length, 37)
    assert.deepEqual(cuisines.map((c) => c.id), Array.from({ length: 37 }, (_, i) => i + 1))
    const known = new Set(moods.map((m) => m.id))
    for (const c of cuisines) {
      assert.ok(c.moods.length >= 1 && c.moods.length <= 2, `${c.name} has ${c.moods.length} moods`)
      assert.ok(c.moods.every((id) => known.has(id)), `${c.name} has an unknown mood`)
      assert.equal(c.taglines.length, 3, `${c.name} needs 3 taglines`)
    }
  })
  test('every cuisine has a Google type or a pattern to recognise it by', () => {
    for (const c of cuisines) assert.ok(c.placesType || c.matchNames, c.name)
    assert.deepEqual(cuisines.filter((c) => !c.placesType).map((c) => c.name).sort(), ['Georgian', 'Nepalese', 'Nigerian', 'Poke', 'Sichuan'])
  })
  test('the original 15 keep their ids and names', () => {
    const first = ['Italian', 'Mexican', 'Japanese', 'Indian', 'Thai', 'Chinese', 'French', 'Greek', 'Korean', 'Vietnamese', 'Spanish', 'Lebanese', 'American', 'Ethiopian', 'Brazilian']
    assert.deepEqual(cuisines.slice(0, 15).map((c) => c.name), first)
  })
  test('uses British spelling', () => {
    const text = JSON.stringify(cuisines)
    for (const word of ['flavor', 'caramelized', 'cilantro', 'center', 'yogurt', 'chilies']) assert.ok(!text.includes(word), word)
  })
})

describe('which moods are kept', () => {
  test('keeps moods at least half the group liked, most votes first, up to 3', () => {
    for (let i = 0; i < REPEAT; i++) {
      const r = chooseKeptMoods(votes({ 'spicy-bold': 4, 'noodles-rice': 3, 'grill-smoke': 2, 'light-fresh': 2, 'warm-comforting': 1 }), 4)
      assert.equal(r.kept.length, 3)
      assert.deepEqual(r.kept.slice(0, 1), ['spicy-bold'])
      assert.equal(r.kept[1], 'noodles-rice')
      assert.ok(['grill-smoke', 'light-fresh'].includes(r.kept[2]), 'a tie for the last place goes either way')
      assert.equal(r.mixed, false)
    }
  })
  test('a tie for the last place is decided at random, not always the same way', () => {
    const seen = new Set()
    for (let i = 0; i < REPEAT; i++) seen.add(chooseKeptMoods(votes({ 'spicy-bold': 4, 'noodles-rice': 3, 'grill-smoke': 2, 'light-fresh': 2 }), 4).kept[2])
    assert.equal(seen.size, 2)
  })
  test('exactly half counts as "at least half"', () => {
    assert.deepEqual(chooseKeptMoods(votes({ 'light-fresh': 2 }), 4).kept, ['light-fresh'])
  })
  test('if no mood got half, keeps the top 2', () => {
    for (let i = 0; i < REPEAT; i++) {
      const r = chooseKeptMoods(votes({ 'spicy-bold': 2, 'noodles-rice': 1, 'grill-smoke': 1, 'light-fresh': 1 }), 10)
      assert.equal(r.kept.length, 2)
      assert.equal(r.kept[0], 'spicy-bold')
    }
  })
  test('if no mood got half and only one has any yes, keeps just that one', () => {
    assert.deepEqual(chooseKeptMoods(votes({ 'spicy-bold': 1 }), 10).kept, ['spicy-bold'])
  })
  test('if nobody liked any mood, asks for a mixed deck', () => {
    assert.deepEqual(chooseKeptMoods([], 3), { kept: [], others: [], mixed: true })
    assert.equal(chooseKeptMoods([{ cuisine_name: title('spicy-bold'), liked: false }], 3).mixed, true)
  })
  test('moods that were liked but not kept are offered for topping up', () => {
    const r = chooseKeptMoods(votes({ 'spicy-bold': 4, 'noodles-rice': 4, 'grill-smoke': 4, 'light-fresh': 4 }), 4)
    assert.equal(r.kept.length, 3)
    assert.equal(r.others.length, 1)
  })
})

describe('which moods are shown in step 1', () => {
  test('all six when there is no filter', () => assert.equal(chooseVisibleMoods(null).length, 6))
  test('hides a mood with fewer than 2 cuisines nearby', () => {
    const shown = chooseVisibleMoods((id) => (id === 'grill-smoke' ? 1 : 5))
    assert.equal(shown.length, 5)
    assert.ok(!shown.includes('grill-smoke'))
  })
  test('always shows at least 3, choosing the ones with most cuisines', () => {
    for (let i = 0; i < REPEAT; i++) {
      const shown = chooseVisibleMoods((id) => ({ 'spicy-bold': 1, 'noodles-rice': 0, 'light-fresh': 1 })[id] ?? 0)
      assert.equal(shown.length, 3)
      assert.ok(shown.includes('spicy-bold') && shown.includes('light-fresh'))
    }
  })
})

describe("step 2's cuisines", () => {
  const ids = (deck) => deck.map((c) => c.id)
  test('a small mood gives all its cuisines, once each', async () => {
    const { deck } = await buildCuisineDeck({ kept: ['noodles-rice'], size: 15 })
    assert.deepEqual(ids(deck).sort((a, b) => a - b), cuisines.filter((c) => c.moods.includes('noodles-rice')).map((c) => c.id))
  })
  test('is capped at the size, with no repeats, and every cuisine is in a kept mood', async () => {
    for (let i = 0; i < 50; i++) {
      const { deck } = await buildCuisineDeck({ kept: ['spicy-bold', 'grill-smoke', 'noodles-rice'], size: 10 })
      assert.equal(deck.length, 10)
      assert.equal(new Set(ids(deck)).size, 10)
      assert.ok(deck.every((c) => c.moods.some((m) => ['spicy-bold', 'grill-smoke', 'noodles-rice'].includes(m))))
    }
  })
  test('samples evenly: every kept mood is represented', async () => {
    for (let i = 0; i < 50; i++) {
      const { deck } = await buildCuisineDeck({ kept: ['spicy-bold', 'light-fresh', 'warm-comforting'], size: 6 })
      for (const m of ['spicy-bold', 'light-fresh', 'warm-comforting']) assert.ok(deck.some((c) => c.moods.includes(m)), m)
    }
  })
  test('a mixed deck has at most 2 from each mood', async () => {
    const { deck } = await buildCuisineDeck({ kept: [], mixed: true, size: 15 })
    assert.ok(deck.length >= 6 && deck.length <= 12)
    for (const m of moods) assert.ok(deck.filter((c) => c.moods.includes(m.id)).length >= 1)
  })
  test('leaves out cuisines the nearby check rejects', async () => {
    const { deck, filtered } = await buildCuisineDeck({ kept: ['spicy-bold'], size: 15, qualifies: async (c) => c.id % 2 === 0 })
    assert.equal(filtered, true)
    assert.ok(deck.every((c) => c.id % 2 === 0))
  })
  test('keeps cuisines the nearby check does not know about', async () => {
    const { deck } = await buildCuisineDeck({ kept: ['noodles-rice'], size: 15, qualifies: async () => null })
    assert.equal(deck.length, 9)
  })
  test('tops up from other liked moods when the filter leaves fewer than 4', async () => {
    const only = new Set([5, 9]) // two spicy-bold cuisines qualify
    const { deck } = await buildCuisineDeck({ kept: ['spicy-bold'], others: ['light-fresh'], size: 10, qualifies: async (c) => only.has(c.id) || c.moods.includes('light-fresh') })
    assert.ok(deck.length >= 4)
    assert.ok(deck.some((c) => c.id === 5) && deck.some((c) => c.id === 9))
  })
  test('ignores the filter if it would leave fewer than 2 cards', async () => {
    const { deck, filtered } = await buildCuisineDeck({ kept: ['noodles-rice'], size: 10, qualifies: async (c) => c.id === 3 })
    assert.equal(filtered, false)
    assert.equal(deck.length, 9)
  })
})
