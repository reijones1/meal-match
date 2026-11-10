import Modal from '../../../core/components/Modal'
import { ResultContainer } from '../../../core/containers'
import SwipeDeck from './SwipeDeck'
import SwipeSettings from './SwipeSettings'
import SoundToggle from './SoundToggle'
import { GearIcon } from './icons'

function SoloScreen({
  onExit,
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
}) {
  if (phase === 'settings') {
    return (
      <div className="app">
        <button
          type="button"
          className="settings-trigger"
          onClick={() => setSettingsOpen(true)}
          aria-label="Session settings"
        >
          <GearIcon />
        </button>

        <h1 className="app-title">Meal Match</h1>
        {deckError && <p className="form-error">{deckError}</p>}
        <button type="button" className="btn btn-primary" onClick={handleStart} disabled={building}>
          {building ? 'Starting…' : 'Start swiping'}
        </button>
        <button type="button" className="btn btn-restart" onClick={onExit}>
          Back to home
        </button>

        {settingsOpen && (
          <Modal title="Session settings" onClose={() => setSettingsOpen(false)}>
            <SwipeSettings settings={settings} onChange={setSettings} disabled={building} />
          </Modal>
        )}
      </div>
    )
  }

  return (
    <div className="app">
      {!isFinished && <SoundToggle />}
      <h1 className="app-title">Meal Match</h1>

      {isFinished ? (
        <ResultContainer
          cuisines={deck}
          answers={answers}
          onRestart={handleRestart}
          secondaryAction={{ label: 'Back to home', onClick: onExit }}
        />
      ) : (
        <>
          <SwipeDeck deck={deck} index={index} onSwipe={handleSwipe} />
          <button type="button" className="btn btn-restart" onClick={onExit}>
            Back to home
          </button>
        </>
      )}
    </div>
  )
}

export default SoloScreen
