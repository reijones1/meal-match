// The head-to-head rules, with no database or Google. Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { chooseTiedToShow, formatSummaryLine, MAX_TIED_CUISINES, pickTopRestaurants, summariseCandidates, tallyVotes } from '../../src/lib/tiebreak.js'

const place = (id, rating, distanceMiles, extra = {}) => ({ id, rating, distanceMiles, ...extra })

describe('how many tied cuisines are shown', () => {
  test('shows all of them up to 4', () => {
    assert.deepEqual(chooseTiedToShow(['A', 'B']), { shown: ['A', 'B'], totalTied: 2 })
    assert.equal(chooseTiedToShow(['A', 'B', 'C', 'D']).shown.length, 4)
  })
  test('with more than 4, picks 4 at random from the tied ones and remembers the total', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F']
    const seen = new Set()
    for (let i = 0; i < 200; i++) {
      const { shown, totalTied } = chooseTiedToShow(names)
      assert.equal(shown.length, MAX_TIED_CUISINES)
      assert.equal(new Set(shown).size, MAX_TIED_CUISINES)
      assert.ok(shown.every((n) => names.includes(n)))
      assert.equal(totalTied, 6)
      shown.forEach((n) => seen.add(n))
    }
    assert.equal(seen.size, 6, 'every tied cuisine can be picked')
  })
})

describe('the top 3 restaurants', () => {
  test('takes the best 3 by rating and closeness', () => {
    const top = pickTopRestaurants([place('far-good', 4.8, 4.5), place('near-good', 4.7, 0.3), place('near-ok', 4.0, 0.2), place('far-bad', 3.1, 4.9), place('mid', 4.4, 1.5)])
    assert.equal(top.length, 3)
    assert.ok(top.some((r) => r.id === 'near-good'))
    assert.ok(!top.some((r) => r.id === 'far-bad'))
  })
  test('fewer than 3 places gives what there is', () => {
    assert.equal(pickTopRestaurants([place('a', 4, 1)]).length, 1)
    assert.equal(pickTopRestaurants([]).length, 0)
  })
})

describe('the summary line', () => {
  const eligible = [place('a', 4, 1, { priceLevel: 'INEXPENSIVE' }), place('b', 4, 1, { priceLevel: 'MODERATE' }), place('c', 4, 1)]
  test('counts open places, the price range and the closest travel time', () => {
    const s = summariseCandidates(eligible, [{ minMinutes: 12 }, { minMinutes: 8 }, { minMinutes: null }], 7)
    assert.equal(formatSummaryLine(s, 'WALKING'), '3 open nearby · £–££ · closest 8 min walk')
  })
  test('a single price tier is shown once; unknown parts are left out', () => {
    const s = summariseCandidates([place('a', 4, 1, { priceLevel: 'MODERATE' })], [{ minMinutes: null }], 1)
    assert.equal(formatSummaryLine(s, 'WALKING'), '1 open nearby · ££')
    assert.equal(formatSummaryLine(summariseCandidates([place('a', 4, 1)], [], 1)), '1 open nearby')
  })
  test('says 20+ when Google hit its cap, and words other travel modes', () => {
    const s = summariseCandidates(eligible, [{ minMinutes: 5 }], 20)
    assert.equal(formatSummaryLine(s, 'TRANSIT'), '3+ open nearby · £–££ · closest 5 min by transit')
    assert.match(formatSummaryLine(s, 'DRIVING'), /5 min drive/)
  })
  test('an empty summary gives an empty line', () => {
    assert.equal(formatSummaryLine({}), '')
    assert.equal(formatSummaryLine(null), '')
  })
})

describe('counting the votes', () => {
  const vote = (member_id, cuisine_name) => ({ member_id, cuisine_name })
  test('a clear leader', () => {
    const r = tallyVotes([vote('m1', 'Thai'), vote('m2', 'Thai'), vote('m3', 'Japanese')], ['m1', 'm2', 'm3'])
    assert.deepEqual({ ...r }, { voted: 3, total: 3, allVoted: true, leaders: ['Thai'] })
  })
  test('a tie lists every leader', () => {
    const r = tallyVotes([vote('m1', 'Thai'), vote('m2', 'Japanese')], ['m1', 'm2'])
    assert.deepEqual(r.leaders.sort(), ['Japanese', 'Thai'])
    assert.equal(r.allVoted, true)
  })
  test('is not finished until every member present has voted', () => {
    const r = tallyVotes([vote('m1', 'Thai')], ['m1', 'm2', 'm3'])
    assert.equal(r.allVoted, false)
    assert.equal(r.voted, 1)
    assert.equal(r.total, 3)
  })
  test('someone who left neither blocks it nor counts', () => {
    const r = tallyVotes([vote('m1', 'Thai'), vote('gone', 'Japanese'), vote('gone2', 'Japanese')], ['m1'])
    assert.equal(r.allVoted, true)
    assert.deepEqual(r.leaders, ['Thai'])
    assert.equal(r.total, 1)
  })
  test('the only voter left after others leave is enough', () => {
    assert.equal(tallyVotes([vote('m1', 'Thai')], ['m1']).allVoted, true)
  })
  test('nobody voted yet, or nobody in the group, is not finished', () => {
    assert.equal(tallyVotes([], ['m1']).allVoted, false)
    assert.equal(tallyVotes([], []).allVoted, false)
  })
})
