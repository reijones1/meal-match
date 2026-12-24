import { useEffect, useState } from 'react'

// However the winner got decided — auto (only one liked), tie-break tap, or a group majority/
// rematch resolving elsewhere and flowing in via props — this is the one place they all land,
// so the short pause before restaurants load only needs to live here once.
const CELEBRATION_MS = 1100

// `predeterminedWinner` is how group mode hands in a winner that's already been decided (by
// its own majority/tiebreak system, before this component ever mounts) — when set, the
// liked/tie-break logic below is only used to derive "also in the running" runner-ups, never
// to decide the winner itself or to prompt a redundant tie-break screen.
//
// `placeVote` (groups only, see usePlaceVote): the vote on a restaurant, which takes the list's place.
//
// `winnerId` and `onWinner` (solo only): the cuisine picked before a refresh, and where to remember a new one.
export function useResult({ cuisines, answers, predeterminedWinner, placeVote, winnerId, onWinner }) {
  const liked = cuisines.filter((c) => answers[c.id])
  const [selectedWinner, setSelectedWinner] = useState(() => liked.find((c) => c.id === winnerId) ?? null)
  const [activeCuisine, setActiveCuisine] = useState(null)
  const [celebrating, setCelebrating] = useState(false)
  // On your own: the restaurant they've picked, which takes the list's place. (A group votes: see `placeVote`.)
  const [pickedPlace, setPickedPlace] = useState(null)

  const winner = predeterminedWinner ?? (liked.length === 1 ? liked[0] : selectedWinner)

  // Depends on winner?.id (a stable primitive), not `winner` itself — a parent re-render can
  // hand this a new-but-equivalent winner object (GroupResultsScreen does this, e.g. while
  // recordSessionResult is still settling), and keying off the object reference would re-run
  // this on every such render, restarting the celebration each time instead of only once per
  // actual result. Deliberately no extra "already celebrated" ref guard on top of that — this
  // effect is naturally idempotent (mount, clean up, and run again always ends with exactly
  // one live timer that clears `celebrating`), and a ref guard here actually breaks that: it
  // survives the mount/cleanup/remount pair React's StrictMode does once in dev, so the
  // second run sees "already celebrated" and skips scheduling a replacement for the one the
  // cleanup just cancelled — leaving `celebrating` stuck true forever.
  useEffect(() => {
    if (!winner) return
    setCelebrating(true)
    const timer = setTimeout(() => setCelebrating(false), CELEBRATION_MS)
    return () => clearTimeout(timer)
  }, [winner?.id])

  // none-liked | tiebreak (several liked and none picked yet) | winner
  const phase = liked.length === 0 ? 'none-liked' : !predeterminedWinner && liked.length > 1 && !winner ? 'tiebreak' : 'winner'
  const others = winner ? liked.filter((c) => c.id !== winner.id) : []
  const vote = celebrating ? null : (placeVote?.shown ?? null)
  const displayedCuisine = vote ? winner : (activeCuisine ?? winner)

  // Whoever was looking at a runner-up's restaurants comes back to the winner's, which is what "See all places" says.
  const isVoteShown = vote !== null
  useEffect(() => {
    if (isVoteShown) setActiveCuisine(null)
  }, [isVoteShown])

  function pickWinner(cuisine) {
    setSelectedWinner(cuisine)
    onWinner?.(cuisine.id)
  }

  // "Just pick for me" on your own: a random one of the cuisines you liked.
  function pickRandom() {
    pickWinner(liked[Math.floor(Math.random() * liked.length)])
  }

  return {
    phase,
    liked,
    winner,
    others,
    displayedCuisine,
    setActiveCuisine,
    vote,
    celebrating,
    setSelectedWinner: pickWinner,
    pickRandom,
    pickedPlace,
    setPickedPlace,
  }
}
