// How votes become a result, including "Craving" and "Not tonight". No database or Google.
// Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { computeMajorityResult, countYeses, CRAVING_WEIGHT, laterTally, rankCuisines } from '../../src/lib/voteRules.js'
import { chooseVisibleMoods, buildCuisineDeck } from '../../src/lib/moodDeck.js'
import { cuisines } from '../../src/data/cuisines.js'
import { moods } from '../../src/data/moods.js'

const yes = (m, c) => ({ member_id: m, cuisine_name: c, liked: true })
const no = (m, c) => ({ member_id: m, cuisine_name: c, liked: false })
const craving = (m, c) => ({ member_id: m, cuisine_name: c, liked: true, reaction: 'craving' })
const veto = (m, c) => ({ member_id: m, cuisine_name: c, liked: false, reaction: 'not_tonight' })

describe('plain yes and no', () => {
  test('the most yeses wins outright, even without a majority', () => {
    assert.equal(computeMajorityResult([yes(1, 'A'), yes(2, 'A'), yes(3, 'B')], 3).winningCuisine, 'A')
    assert.equal(computeMajorityResult([yes(1, 'A'), yes(2, 'A'), yes(3, 'B'), no(4, 'A'), no(5, 'A')], 5).winningCuisine, 'A')
  })
  test('an exact tie for the lead is a draw', () => {
    const r = computeMajorityResult([yes(1, 'A'), yes(2, 'B')], 2)
    assert.deepEqual(r.topNames.sort(), ['A', 'B'])
    assert.equal(r.winningCuisine, null)
  })
  test('nobody liked anything', () => {
    assert.deepEqual(computeMajorityResult([no(1, 'A'), no(2, 'A')], 2).topNames, [])
  })
  test('votes not on the deck are ignored', () => {
    assert.equal(computeMajorityResult([yes(1, 'Mood'), yes(1, 'A')], 1, ['A']).winningCuisine, 'A')
  })
  test('the runners-up are listed best first', () => {
    const rows = [yes(1, 'A'), yes(2, 'A'), yes(3, 'A'), yes(1, 'B'), yes(2, 'B'), yes(1, 'C'), no(3, 'B'), no(3, 'C'), no(2, 'C')]
    assert.deepEqual(rankCuisines(rows).ranked, ['A', 'B', 'C'])
  })
})

describe('Craving', () => {
  test('is worth 1.5 yeses', () => assert.equal(CRAVING_WEIGHT, 1.5))
  test('beats one yes, loses to two', () => {
    assert.equal(computeMajorityResult([craving(1, 'A'), yes(2, 'B')], 2).winningCuisine, 'A')
    assert.equal(computeMajorityResult([craving(1, 'A'), yes(2, 'B'), yes(3, 'B')], 3).winningCuisine, 'B')
  })
  test('only one Craving per person counts: a second is a plain yes', () => {
    const rows = [craving(1, 'A'), craving(1, 'B'), yes(2, 'B')]
    // A: 1.5. B: 1 + 1 = 2.
    assert.equal(computeMajorityResult(rows, 2).winningCuisine, 'B')
  })
})

describe('Not tonight', () => {
  test('one veto takes a cuisine out, however much else it got', () => {
    const r = computeMajorityResult([yes(1, 'A'), craving(2, 'A'), veto(3, 'A'), yes(1, 'B'), no(2, 'B'), no(3, 'B')], 3)
    assert.equal(r.winningCuisine, 'B')
    assert.deepEqual(r.vetoed, ['A'])
    assert.equal(r.softened, false)
  })
  test('if everything that got a yes is vetoed, the vetoes are softened: fewest vetoes, then most points', () => {
    const rows = [yes(1, 'A'), yes(2, 'A'), veto(3, 'A'), veto(4, 'A'), yes(1, 'B'), veto(2, 'B')]
    const r = computeMajorityResult(rows, 4)
    assert.equal(r.softened, true)
    assert.equal(r.winningCuisine, 'B') // 1 veto beats 2 vetoes
  })
  test('softened with equal vetoes: points decide', () => {
    const r = computeMajorityResult([yes(1, 'A'), yes(2, 'A'), veto(3, 'A'), yes(1, 'B'), veto(3, 'B')], 3)
    assert.equal(r.winningCuisine, 'A')
  })
  test('a veto on a cuisine nobody liked changes nothing', () => {
    const r = computeMajorityResult([yes(1, 'A'), veto(2, 'B'), yes(2, 'A')], 2)
    assert.equal(r.winningCuisine, 'A')
    assert.equal(r.softened, false)
  })
})

describe('host deck settings', () => {
  test('with nothing switched off, every mood is offered', () => {
    assert.equal(chooseVisibleMoods(null).length, 6)
  })
  test('a switched-off mood is not offered, and neither is one with no cuisines left on', () => {
    const offMoods = ['spicy-bold']
    assert.ok(!chooseVisibleMoods(null, { offMoods }).includes('spicy-bold'))
    const offCuisines = cuisines.filter((c) => c.moods.includes('grill-smoke')).map((c) => c.id)
    assert.ok(!chooseVisibleMoods(null, { offCuisines }).includes('grill-smoke'))
  })
  test('too many switched off is ignored: at least 3 moods stay', () => {
    const offMoods = moods.slice(0, 5).map((m) => m.id)
    assert.ok(chooseVisibleMoods(null, { offMoods }).length >= 3)
  })
  test('switched-off cuisines never come up, even when their mood is kept', async () => {
    const offCuisines = cuisines.filter((c) => c.moods.includes('noodles-rice')).slice(0, 4).map((c) => c.id)
    for (let i = 0; i < 100; i++) {
      const { deck } = await buildCuisineDeck({ kept: ['noodles-rice'], size: 10, offCuisines })
      assert.ok(deck.every((c) => !offCuisines.includes(c.id)))
      assert.ok(deck.length >= 4)
    }
  })
})

describe('copies of the result arriving out of order', () => {
  const tied = { id: 't1', created_at: '2026-12-22T19:00:00Z', candidate_cuisines: ['Thai', 'Ramen', 'Greek', 'Korean', 'Indian'], winning_cuisine: null, skip_rematch: false }
  const narrowed = { ...tied, candidate_cuisines: ['Thai', 'Ramen', 'Greek', 'Korean'] }
  const hostPicks = { ...narrowed, skip_rematch: true }
  const decided = { ...hostPicks, winning_cuisine: 'Thai' }
  const inOrder = [tied, narrowed, hostPicks, decided]

  test('moves forwards, and a late copy never takes it back', () => {
    for (let i = 0; i < inOrder.length; i += 1) {
      for (let j = 0; j < inOrder.length; j += 1) {
        assert.equal(laterTally(inOrder[i], inOrder[j]), inOrder[Math.max(i, j)], `had ${i}, then ${j} arrived`)
      }
    }
  })

  test('a different result is only taken if it is newer (another round, or a quick pick)', () => {
    const next = { ...tied, id: 't2', created_at: '2026-12-22T19:10:00Z' }
    assert.equal(laterTally(decided, next), next)
    assert.equal(laterTally(next, decided), next)
  })

  test('nothing yet, or nothing new', () => {
    assert.equal(laterTally(null, tied), tied)
    assert.equal(laterTally(tied, null), tied)
    assert.equal(laterTally(null, null), null)
    assert.equal(laterTally(tied, structuredClone(tied)), tied)
  })
})

describe('how many said yes to the winner', () => {
  test('out of everyone who voted on this deck, however they said yes', () => {
    const rows = [yes(1, 'A'), craving(2, 'A'), no(3, 'A'), no(4, 'A'), yes(4, 'B')]
    assert.deepEqual(countYeses(rows, 'A', ['A', 'B']), { yes: 2, of: 4 })
  })
  test('left-over votes from another deck are not counted', () => {
    assert.deepEqual(countYeses([yes(1, 'A'), yes(2, 'Spicy & bold')], 'A', ['A']), { yes: 1, of: 1 })
  })
  test('nothing to say if nobody voted for it here', () => {
    assert.equal(countYeses([yes(1, 'B')], 'A', ['B']), null)
    assert.equal(countYeses([], 'A', null), null)
  })
})
