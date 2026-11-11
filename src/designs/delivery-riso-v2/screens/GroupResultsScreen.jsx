import { GroupRestaurantsContainer, ResultContainer } from '../../../core/containers'
import TieBreakScreen from './TieBreakScreen'
import DrawScreen from './DrawScreen'
import { ResultsLoading } from './Loading'

// What everyone sees after swiping. `phase` and the handlers come from core/hooks/useGroupResult.
function GroupResultsScreen({
  group,
  isHost,
  onPlayAgain,
  phase,
  tally,
  groupRow,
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
    return <ResultsLoading headline="Everyone's voted. Counting the votes…" showMap={false} />
  }

  const playAgain = { label: 'Play again', onClick: onPlayAgain }

  if (phase === 'none-liked') {
    return <ResultContainer cuisines={[]} answers={{}} onRestart={handleBackHome} restartLabel="Leave group" secondaryAction={playAgain} />
  }

  if (phase === 'winner') {
    return (
      <ResultContainer
        cuisines={resolvedItems}
        answers={winnerAnswers}
        predeterminedWinner={winnerItem}
        voteGroup={group}
        onRestart={handleBackHome}
        restartLabel="Leave group"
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

  // No majority: the host can play the one rematch round, or skip to picking.
  if (phase === 'draw') {
    return (
      <div className="results">
        <DrawScreen
          roundLabel="After round 1"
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
      <TieBreakScreen
        roundLabel={`After round ${groupRow?.is_rematch ? 2 : 1} · Tiebreak`}
        cuisines={resolvedItems}
        onPick={handleDecide}
        onPickRandom={handlePickRandom}
        interactive={isHost}
      />
      {isHost && deciding && <p className="restaurant-status">Saving…</p>}
      {decideError && <p className="form-error">{decideError}</p>}
      {rematchError && <p className="form-error">{rematchError}</p>}
    </div>
  )
}

export default GroupResultsScreen
