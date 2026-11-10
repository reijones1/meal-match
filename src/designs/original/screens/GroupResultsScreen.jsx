import { GroupRestaurantsContainer, ResultContainer } from '../../../core/containers'
import TieBreakScreen from './TieBreakScreen'
import DrawScreen from './DrawScreen'

// What everyone sees after swiping. `phase` and the handlers come from core/hooks/useGroupResult.
function GroupResultsScreen({
  group,
  isHost,
  onPlayAgain,
  phase,
  tally,
  resolvedItems,
  winnerItem,
  winnerAnswers,
  deciding,
  decideError,
  rematching,
  rematchError,
  handleDecide,
  handlePickRandom,
  handleBreakTie,
  handleSkipRematch,
  handleBackHome,
}) {
  if (phase === 'loading') {
    return <p className="restaurant-status">Tallying votes…</p>
  }

  const playAgain = { label: 'Play again', onClick: onPlayAgain }

  if (phase === 'none-liked') {
    return <ResultContainer cuisines={[]} answers={{}} onRestart={handleBackHome} secondaryAction={playAgain} />
  }

  if (phase === 'winner') {
    return (
      <ResultContainer
        cuisines={resolvedItems}
        answers={winnerAnswers}
        predeterminedWinner={winnerItem}
        onRestart={handleBackHome}
        secondaryAction={playAgain}
        renderResults={(displayedCuisine) => (
          <GroupRestaurantsContainer
            group={group}
            isHost={isHost}
            cuisine={displayedCuisine}
            sessionWinnerName={tally.winning_cuisine}
          />
        )}
      />
    )
  }

  if (phase === 'draw') {
    return (
      <div className="results">
        <DrawScreen
          cuisines={resolvedItems}
          interactive={isHost}
          breaking={rematching}
          onBreakTie={handleBreakTie}
          onSkip={handleSkipRematch}
        />
        {rematchError && <p className="form-error">{rematchError}</p>}
      </div>
    )
  }

  return (
    <div className="results">
      <TieBreakScreen cuisines={resolvedItems} onPick={handleDecide} onPickRandom={handlePickRandom} interactive={isHost} />
      {isHost && deciding && <p className="restaurant-status">Saving…</p>}
      {decideError && <p className="form-error">{decideError}</p>}
      {rematchError && <p className="form-error">{rematchError}</p>}
    </div>
  )
}

export default GroupResultsScreen
