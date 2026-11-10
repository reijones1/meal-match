import { useState } from 'react'
import { buildDeck, DEFAULT_SETTINGS } from '../../lib/deck'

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

  async function handleStart() {
    setBuilding(true)
    setDeckError('')
    try {
      const built = await buildDeck(settings)
      if (built.length === 0) {
        setDeckError('No cards are available right now. Please try again.')
        return
      }
      setDeck(built)
      setIndex(0)
      setAnswers({})
      setPhase('swiping')
    } catch (err) {
      setDeckError(err.message || 'Could not build the deck. Please try again.')
    } finally {
      setBuilding(false)
    }
  }

  function handleSwipe(direction, item) {
    const current = item ?? deck[index]
    setAnswers((prev) => ({ ...prev, [current.id]: direction === 'right' }))
    setIndex((prev) => prev + 1)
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
    handleRestart,
  }
}
