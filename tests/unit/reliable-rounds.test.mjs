// The pieces that keep a round going through bad signal, locked phones and refreshes. No database.
// Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createCatchUp, unlessSame } from '../../src/lib/catchUp.js'
import { keepTrying } from '../../src/lib/keepTrying.js'
import { keepLastSwipe, readLastSwipe } from '../../src/lib/lastSwipe.js'
import { clearSession, clearSolo, MAX_AGE_MS, readSession, readSolo, saveSession, saveSolo, screenToReturnTo } from '../../src/lib/savedSession.js'
import { shuffleBySeed } from '../../src/lib/shuffle.js'
import { addVotes, countOtherLikes, hasFinishedDeck, resumeDeck } from '../../src/lib/votes.js'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const quick = { waitsMs: [1], timeoutMs: 30 }

describe('keepTrying', () => {
  test('carries on after failures, whether returned or thrown, until it works', async () => {
    let tries = 0
    const worked = await keepTrying(async () => {
      tries += 1
      if (tries === 1) return 'retry'
      if (tries === 2) throw new Error('no signal')
      return 'done'
    }, quick)
    assert.equal(worked, true)
    assert.equal(tries, 3)
  })

  test("stops when told there's no point", async () => {
    let tries = 0
    assert.equal(await keepTrying(async () => ((tries += 1), 'stop'), quick), false)
    assert.equal(tries, 1)
  })

  test('gives up after the number of tries it was given', async () => {
    let tries = 0
    assert.equal(await keepTrying(async () => ((tries += 1), 'retry'), { ...quick, tries: 3 }), false)
    assert.equal(tries, 3)
  })

  test('a try that hangs is given up on, and its signal is aborted', async () => {
    const signals = []
    const worked = await keepTrying((signal) => {
      signals.push(signal)
      return signals.length === 1 ? new Promise(() => {}) : 'done'
    }, quick)
    assert.equal(worked, true)
    assert.equal(signals[0].aborted, true)
    assert.equal(signals[1].aborted, false)
  })

  test('stops straight away when aborted, even in the middle of a wait', async () => {
    const controller = new AbortController()
    const started = Date.now()
    const result = keepTrying(async () => 'retry', { waitsMs: [60_000], signal: controller.signal })
    await sleep(5)
    controller.abort()
    assert.equal(await result, false)
    assert.ok(Date.now() - started < 1000)
  })
})

describe('createCatchUp', () => {
  test('asked several times at once, it reads once', async () => {
    let reads = 0
    const catchUp = createCatchUp(async () => (reads += 1), { settleMs: 5 })
    catchUp.ask()
    catchUp.ask()
    catchUp.ask()
    await sleep(30)
    assert.equal(reads, 1)
  })

  test('asked during a read, it reads once more afterwards and never two at a time', async () => {
    let reads = 0
    let running = 0
    let most = 0
    const catchUp = createCatchUp(
      async () => {
        reads += 1
        running += 1
        most = Math.max(most, running)
        await sleep(30)
        running -= 1
      },
      { settleMs: 1 },
    )
    catchUp.ask()
    await sleep(15)
    catchUp.ask()
    await sleep(5)
    catchUp.ask()
    await sleep(120)
    assert.equal(reads, 2)
    assert.equal(most, 1)
  })

  test("a steady timer doesn't add reads while one is under way", async () => {
    let reads = 0
    const catchUp = createCatchUp(async () => ((reads += 1), sleep(40)), { settleMs: 1 })
    for (let i = 0; i < 6; i += 1) {
      catchUp.tick()
      await sleep(5)
    }
    assert.equal(reads, 1)
  })

  test('carries on after a read that failed, and after one that got stuck', async (t) => {
    t.mock.method(console, 'warn', () => {})
    let reads = 0
    const catchUp = createCatchUp(
      async () => {
        reads += 1
        if (reads === 1) throw new Error('no signal')
        if (reads === 2) await new Promise(() => {})
      },
      { settleMs: 1, stuckMs: 20 },
    )
    catchUp.ask()
    await sleep(10)
    catchUp.ask()
    await sleep(40)
    catchUp.ask()
    await sleep(10)
    assert.equal(reads, 3)
  })

  // The check-ins that say "I'm still here" count on this: miss three in a row and a phone counts as quiet.
  test('a read that hangs costs a steady timer one turn and no more, if it is given up on before the next', async () => {
    let reads = 0
    const catchUp = createCatchUp(async () => ((reads += 1), new Promise(() => {})), { settleMs: 1, stuckMs: 25 })
    for (let i = 0; i < 3; i += 1) {
      catchUp.tick()
      await sleep(30)
    }
    assert.equal(reads, 3)
  })

  test('does nothing once cancelled', async () => {
    let reads = 0
    const catchUp = createCatchUp(async () => (reads += 1), { settleMs: 5 })
    catchUp.ask()
    catchUp.cancel()
    await sleep(20)
    assert.equal(reads, 0)
  })

  test('unlessSame keeps the old object when nothing changed, whatever order the fields are in', () => {
    const before = [{ id: 1, name: 'Sam', at: { lat: 1, lng: 2 } }]
    assert.equal(unlessSame([{ name: 'Sam', at: { lng: 2, lat: 1 }, id: 1 }])(before), before)
    const after = [{ id: 1, name: 'Sam', at: { lat: 1, lng: 3 } }]
    assert.equal(unlessSame(after)(before), after)
    assert.equal(unlessSame(after)(null), after)
  })
})

describe('votes', () => {
  const deck = ['Thai', 'Ramen', 'Greek'].map((name) => ({ name }))
  const row = (member_id, cuisine_name, liked) => ({ member_id, cuisine_name, liked })

  test('votes only ever add up: an older answer from the database takes nothing away', () => {
    const live = addVotes({}, [row('a', 'Thai', true), row('a', 'Ramen', false)])
    assert.equal(addVotes(live, [row('a', 'Thai', true)]), live)
    assert.deepEqual(addVotes(live, [row('b', 'Thai', false)]), { a: { Thai: true, Ramen: false }, b: { Thai: false } })
  })

  test('someone has finished once every card on this deck has a vote, liked or not', () => {
    const votes = addVotes({}, [row('a', 'Thai', true), row('a', 'Ramen', false), row('a', 'Spicy & bold', true)])
    assert.equal(hasFinishedDeck(votes, 'a', deck), false) // three votes, but one is for a mood
    assert.equal(hasFinishedDeck(addVotes(votes, [row('a', 'Greek', false)]), 'a', deck), true)
    assert.equal(hasFinishedDeck(votes, 'b', deck), false)
    assert.equal(hasFinishedDeck(votes, 'a', null), false)
  })

  test('the tease counts other people who said yes', () => {
    const votes = addVotes({}, [row('a', 'Thai', true), row('b', 'Thai', true), row('c', 'Thai', false)])
    assert.equal(countOtherLikes(votes, 'Thai', 'a'), 1)
    assert.equal(countOtherLikes(votes, 'Thai', 'c'), 2)
    assert.equal(countOtherLikes(votes, 'Greek', 'a'), 0)
  })

  test('coming back carries on from the next card', () => {
    const { deck: ordered, index } = resumeDeck(deck, addVotes({}, [row('a', 'Ramen', true)]), 'a')
    assert.deepEqual(ordered.map((c) => c.name), ['Ramen', 'Thai', 'Greek'])
    assert.equal(index, 1)
    assert.deepEqual(resumeDeck(deck, {}, 'a'), { deck, index: 0 })
  })
})

describe('the order of the cards', () => {
  const cards = ['Thai', 'Greek', 'Ramen', 'Pizza', 'Tacos', 'Sushi']

  test('is the same again for the same person and round, however the cards arrive', () => {
    const order = shuffleBySeed(cards, 'sam round 1')
    assert.deepEqual([...order].sort(), [...cards].sort())
    assert.deepEqual(shuffleBySeed([...cards].reverse(), 'sam round 1'), order)
    assert.deepEqual(shuffleBySeed(cards.map((name) => ({ name })), 'sam round 1', (c) => c.name).map((c) => c.name), order)
  })

  test('differs between people and rounds, and every card comes first equally often', () => {
    const rounds = 6000
    const first = {}
    const orders = new Set()
    for (let i = 0; i < rounds; i += 1) {
      const order = shuffleBySeed(cards, `person ${i}`)
      first[order[0]] = (first[order[0]] ?? 0) + 1
      orders.add(order.join())
    }
    for (const name of cards) assert.ok(Math.abs(first[name] - rounds / 6) < rounds / 60, `${name} came first ${first[name]} times`)
    assert.equal(orders.size, 720, 'every possible order turns up')
  })
})

describe('saved session', () => {
  const fakeStorage = () => {
    const map = new Map()
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }
  }
  const session = { group: { id: 'g', room_code: 'ABC123' }, memberId: 'm', screen: 'swipe' }

  test('comes back as saved, until it is too old or cleared', () => {
    const storage = fakeStorage()
    saveSession(session, { storage, now: 1000 })
    const { savedAt: _savedAt, ...back } = readSession({ storage, now: 2000 })
    assert.deepEqual(back, session)
    assert.equal(readSession({ storage, now: 1000 + MAX_AGE_MS }), null)
    clearSession({ storage })
    assert.equal(readSession({ storage, now: 2000 }), null)
  })

  test('nothing saved, nonsense, or blocked storage all mean starting from the home page', () => {
    assert.equal(readSession({ storage: fakeStorage() }), null)
    const storage = fakeStorage()
    storage.setItem('mealmatch-session', '{broken')
    assert.equal(readSession({ storage }), null)
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    assert.equal(readSession({ storage: blocked }), null)
    assert.doesNotThrow(() => saveSession(session, { storage: blocked }))
  })

  test('a round on your own is kept the same way, apart from the group one', () => {
    const storage = fakeStorage()
    const round = { stage: 'cuisines', deck: [{ id: 'thai' }], index: 1, answers: { thai: true }, winnerId: null }
    saveSolo(round, { storage, now: 1000 })
    const { savedAt: _savedAt, ...back } = readSolo({ storage, now: 2000 })
    assert.deepEqual(back, round)
    assert.equal(readSession({ storage, now: 2000 }), null)
    assert.equal(readSolo({ storage, now: 1000 + MAX_AGE_MS }), null)
    clearSolo({ storage })
    assert.equal(readSolo({ storage, now: 2000 }), null)
    storage.setItem('mealmatch-solo', '{broken')
    assert.equal(readSolo({ storage }), null)
  })

  test('the screen to return to follows the group, not the screen they left', () => {
    const at = (saved, roundStarted, hasResult) => screenToReturnTo(saved, { roundStarted, hasResult })
    assert.equal(at('lobby', false, false), 'lobby')
    assert.equal(at('lobby', true, false), 'swipe', 'the round started while they were refreshing')
    assert.equal(at('swipe', true, false), 'swipe')
    assert.equal(at('swipe', true, true), 'results', 'the last vote came in while they were refreshing')
    assert.equal(at('results', true, true), 'results')
    assert.equal(at('lobby', true, true), 'lobby', 'back in the lobby after "Play again", before the host')
    assert.equal(at('results', false, true), 'results', 'the host has gone back to the lobby, they have not')
  })
})

describe('the swipe that can still be undone', () => {
  const inMemory = () => {
    const kept = new Map()
    return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }
  }
  const round = { memberId: 'sam', startedAt: '2026-12-24T18:00:00Z' }
  const swipe = { name: 'Thai', liked: true, reaction: 'craving' }

  test('comes back after a refresh, only for the same person and round', () => {
    const storage = inMemory()
    keepLastSwipe({ ...swipe, ...round }, { storage })
    assert.deepEqual(readLastSwipe(round, { storage }), swipe)
    assert.equal(readLastSwipe({ ...round, startedAt: 'later' }, { storage }), null)
    assert.equal(readLastSwipe({ ...round, memberId: 'alex' }, { storage }), null)
  })

  test('is forgotten once saved or undone, and copes with storage that is blocked or full of rubbish', () => {
    const storage = inMemory()
    keepLastSwipe({ ...swipe, ...round }, { storage })
    keepLastSwipe(null, { storage })
    assert.equal(readLastSwipe(round, { storage }), null)
    storage.setItem('mealmatch-last-swipe', 'rubbish')
    assert.equal(readLastSwipe(round, { storage }), null)
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    keepLastSwipe({ ...swipe, ...round }, { storage: blocked })
    assert.equal(readLastSwipe(round, { storage: blocked }), null)
  })
})
