import { GroupRestaurantsContainer, ResultContainer } from '../../../core/containers'
import TieBreakScreen from './TieBreakScreen'
import HeadToHead from './HeadToHead'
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
  yesCount,
  deciding,
  decideError,
  rematchError,
  headToHead,
  placeVote,
  handleDecide,
  handlePickRandom,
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
        placeVote={placeVote}
        yesCount={yesCount}
        onRestart={handleBackHome}
        restartLabel="Leave group"
        secondaryAction={playAgain}
        renderResults={(displayedCuisine) => (
          <GroupRestaurantsContainer
            group={group}
            isHost={isHost}
            cuisine={displayedCuisine}
            sessionWinnerName={tally.winning_cuisine}
            placeVote={placeVote}
          />
        )}
      />
    )
  }

  // A draw: everyone sees the tied cuisines with real restaurants and votes for one.
  if (phase === 'draw') {
    return (
      <div className="results">
        <HeadToHead {...headToHead} isHost={isHost} onSkip={handleSkipRematch} />
        {rematchError && <p className="form-error" role="alert">{rematchError}</p>}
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
      {decideError && <p className="form-error" role="alert">{decideError}</p>}
      {rematchError && <p className="form-error" role="alert">{rematchError}</p>}
    </div>
  )
}

export default GroupResultsScreen
