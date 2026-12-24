import { useEffect, useRef, useState } from 'react'
import { buildDeck, CARD_TYPES, GROUP_DEFAULT_SETTINGS, normalizeSettings, resolveDeckItems } from '../../lib/deck'
import { friendlyMessage } from '../../lib/friendlyMessage'
import { getCurrentPosition } from '../../lib/geolocation'
import { buildCuisineDeck, chooseKeptMoods, chooseVisibleMoods, moodCardsFor } from '../../lib/moodDeck'
import { createNearbyChecker } from '../../lib/nearbyCuisines'
import { clearSolo, readSolo, saveSolo } from '../../lib/savedSession'
import { shuffleArray } from '../../lib/shuffle'

// The radius the solo results screen starts with (see useSoloRestaurants), so the deck only has
// cuisines that screen will find places for. How long each step waits for the checks.
const SOLO_RADIUS_MILES = 3
const CHECK_WAIT_MS = 4000

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// A round on your own has the same two steps as a group's: the moods, then cuisines from the moods you liked.
// Nothing is sent to the database.
export function useSoloSession() {
  const [saved] = useState(readSolo) // where this tab was before a refresh, if it was in the middle of something
  const [phase, setPhase] = useState(saved ? 'swiping' : 'settings') // settings | swiping
  const [settings, setSettings] = useState(saved?.settings ?? GROUP_DEFAULT_SETTINGS)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [building, setBuilding] = useState(false)
  const [deckError, setDeckError] = useState('')

  const [stage, setStage] = useState(saved?.stage ?? null) // moods | cuisines; null for a single deck (dishes)
  const [deck, setDeck] = useState(saved?.deck ?? [])
  const [index, setIndex] = useState(saved?.index ?? 0)
  const [answers, setAnswers] = useState(saved?.answers ?? {}) // { [itemId]: true (yes) | false (no) }
  const [winnerId, setWinnerId] = useState(saved?.winnerId ?? null) // picked when they liked several
  const [choosingStep2, setChoosingStep2] = useState(false)

  const isFinished = index >= deck.length

  // A phone often reloads the page when someone comes back from Google Maps, so the round is kept for this tab.
  // Only the cards, the answers and the settings: never a location or a restaurant.
  useEffect(() => {
    if (phase === 'swiping') saveSolo({ settings, stage, deck, index, answers, winnerId })
    else clearSolo()
  }, [phase, settings, stage, deck, index, answers, winnerId])

  // Going home (not a refresh, which doesn't run this) forgets it.
  useEffect(() => () => clearSolo(), [])

  // As soon as the person's location is known, start counting open restaurants nearby for each
  // cuisine (free requests, kept in memory), so the round can leave out moods and cuisines with no good
  // options. A refused location or a failed check just means no filtering. Not needed once the cuisines are chosen.
  const checkerRef = useRef(null)
  const needsChecks = phase === 'settings' || stage === 'moods'
  useEffect(() => {
    if (!needsChecks || checkerRef.current) return undefined
    let cancelled = false
    getCurrentPosition()
      .then((coords) => {
        if (!cancelled && import.meta.env.VITE_GOOGLE_PLACES_API_KEY) {
          checkerRef.current = createNearbyChecker({ center: coords, radiusMiles: SOLO_RADIUS_MILES })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [needsChecks])

  // The checks once they're in, or null if they aren't in time or didn't work.
  async function nearbyChecks() {
    const checker = checkerRef.current
    if (checker) await Promise.race([checker.ready, wait(CHECK_WAIT_MS)])
    return checker?.usable ? checker : null
  }

  function showDeck(cards, newStage) {
    setStage(newStage)
    setDeck(cards)
    setIndex(0)
    setAnswers({})
    setWinnerId(null)
  }

  async function handleStart() {
    setBuilding(true)
    setDeckError('')
    try {
      const { cardType, offMoods, offCuisines } = normalizeSettings(settings)
      const twoStep = cardType === CARD_TYPES.CUISINES
      const checker = twoStep ? await nearbyChecks() : null
      const cards = twoStep
        ? shuffleArray(moodCardsFor(chooseVisibleMoods(checker && ((id) => checker.qualifyingCount(id)), { offMoods, offCuisines })))
        : await buildDeck(settings)
      if (cards.length === 0) {
        setDeckError('No cards are available right now. Please try again.')
        return
      }
      showDeck(cards, twoStep ? 'moods' : null)
      setPhase('swiping')
    } catch (err) {
      setDeckError(friendlyMessage(err, 'Could not build the deck. Please try again.'))
    } finally {
      setBuilding(false)
    }
  }

  // The moods are done: choose the cuisines by the same rules as a group of one.
  async function startStep2(moodAnswers) {
    setChoosingStep2(true)
    const { deckSize, offCuisines } = normalizeSettings(settings)
    const votes = deck.map((mood) => ({ cuisine_name: mood.name, liked: moodAnswers[mood.id] }))
    const plan = { ...chooseKeptMoods(votes, 1), size: deckSize, offCuisines }
    const checker = await nearbyChecks()
    // A few cuisines are only checked now. If Google is slow to answer, go without the checks.
    const checked =
      checker &&
      (await Promise.race([buildCuisineDeck({ ...plan, qualifies: (cuisine) => checker.qualifies(cuisine) }), wait(CHECK_WAIT_MS)]))
    const { deck: cuisineDeck } = checked || (await buildCuisineDeck(plan))
    showDeck(await resolveDeckItems(CARD_TYPES.CUISINES, cuisineDeck.map((c) => c.name)), 'cuisines')
    setChoosingStep2(false)
  }

  function handleSwipe(direction, item) {
    if (choosingStep2) return
    const current = item ?? deck[index]
    const next = { ...answers, [current.id]: direction === 'right' }
    // The last mood stays the current card until step 2 is ready, so a design always has a card to show.
    if (stage === 'moods' && index === deck.length - 1) {
      startStep2(next)
      return
    }
    setAnswers(next)
    setIndex((prev) => prev + 1)
  }

  function handleUndo() {
    const last = deck[index - 1]
    if (!last) return
    setAnswers(({ [last.id]: _undone, ...rest }) => rest)
    setIndex(index - 1)
  }

  function handleRestart() {
    setPhase('settings')
  }

  return {
    phase,
    settings,
    setSettings,
    settingsOpen,
    setSettingsOpen,
    building,
    deckError,
    deck,
    index,
    answers,
    isFinished,
    step: stage === 'moods' ? 1 : stage === 'cuisines' ? 2 : null,
    choosingStep2,
    winnerId,
    setWinnerId,
    handleStart,
    handleSwipe,
    canUndo: index > 0 && !isFinished,
    handleUndo,
    handleRestart,
  }
}
