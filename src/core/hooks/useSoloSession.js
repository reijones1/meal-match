import { useEffect, useRef, useState } from 'react'
import { buildDeck, DEFAULT_SETTINGS } from '../../lib/deck'
import { friendlyMessage } from '../../lib/friendlyMessage'
import { getCurrentPosition } from '../../lib/geolocation'
import { createNearbyChecker } from '../../lib/nearbyCuisines'

// The radius the solo results screen starts with (see useSoloRestaurants), so the deck only has
// cuisines that screen will find places for. How long Start waits for the checks.
const SOLO_RADIUS_MILES = 3
const CHECK_WAIT_MS = 4000

export function useSoloSession() {
  const [phase, setPhase] = useState('settings') // settings | swiping
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [building, setBuilding] = useState(false)
  const [deckError, setDeckError] = useState('')

  const [deck, setDeck] = useState([])
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState({}) // { [itemId]: true (yes) | false (no) }

  const isFinished = index >= deck.length

  // As soon as the person's location is known, start counting open restaurants nearby for each
  // cuisine (free requests, kept in memory), so the deck can leave out cuisines with no good
  // options. A refused location or a failed check just means no filtering.
  const checkerRef = useRef(null)
  useEffect(() => {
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
  }, [])

  async function handleStart() {
    setBuilding(true)
    setDeckError('')
    try {
      const checker = checkerRef.current
      if (checker) await Promise.race([checker.ready, new Promise((resolve) => setTimeout(resolve, CHECK_WAIT_MS))])
      const built = await buildDeck(settings, { qualifies: checker?.usable ? (cuisine) => checker.qualifies(cuisine) : null })
      if (built.length === 0) {
        setDeckError('No cards are available right now. Please try again.')
        return
      }
      setDeck(built)
      setIndex(0)
      setAnswers({})
      setPhase('swiping')
    } catch (err) {
      setDeckError(friendlyMessage(err, 'Could not build the deck. Please try again.'))
    } finally {
      setBuilding(false)
    }
  }

  function handleSwipe(direction, item) {
    const current = item ?? deck[index]
    setAnswers((prev) => ({ ...prev, [current.id]: direction === 'right' }))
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
    handleStart,
    handleSwipe,
    canUndo: index > 0 && !isFinished,
    handleUndo,
    handleRestart,
  }
}
