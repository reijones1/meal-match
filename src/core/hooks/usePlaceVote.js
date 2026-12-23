import { useCallback, useEffect, useRef, useState } from 'react'
import { unlessSame } from '../../lib/catchUp'
import { describePlaceVote, placeMessage, sendPlace } from '../../lib/placeVote'
import { castPlaceVote, decidePlaceVote, openPlaceVote } from '../../lib/placeVoteData'
import { supabase } from '../../lib/supabase'
import { useCatchUp, WAITING_MS } from './useCatchUp'
import { usePlaceDescriptions } from './usePlaceDescriptions'
import { useShare } from './useShare'

// With no vote open there's nothing to wait for, only the host changing the search area.
const SETTLED_MS = 15000
// How long the list stays hidden while this finds out whether there's a vote on it.
const ANSWER_LIMIT_MS = 4000

// Once a cuisine has won, the best places on the group's list go to a vote, and everyone ends up with the same
// one. The database runs the vote and opens it by itself (see placeVoteData.js), so this only keeps asking how it
// stands, and passes on taps. Lives with the result rather than the list, because the headline depends on it.
export function usePlaceVote({ groupId, active, memberIds }) {
  const [vote, setVote] = useState(null)
  const [firstId, setFirstId] = useState(null) // the first vote seen here; a different one means new places
  const [listFor, setListFor] = useState(null) // which stage of the vote they left to look at the whole list
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const tapsAnsweredRef = useRef(0)
  const waitingRef = useRef([]) // whoever asked, and is waiting for the next answer

  const open = vote !== null && !vote.chosen
  const catchUp = useCatchUp(
    async (signal) => {
      if (!active) return
      const waiting = waitingRef.current.splice(0)
      const tapsBefore = tapsAnsweredRef.current
      try {
        const answer = await openPlaceVote(groupId)
        if (signal.aborted) return
        // A tap has been answered since this was asked, and this may be from before it.
        if (tapsAnsweredRef.current !== tapsBefore) catchUp()
        else show(answer)
      } finally {
        waiting.forEach((done) => done())
      }
    },
    { everyMs: active ? (open ? WAITING_MS : SETTLED_MS) : null },
  )

  function show(answer) {
    setVote(unlessSame(answer))
    if (answer) setFirstId((known) => known ?? answer.id)
  }

  // Straight away, and whenever someone leaves: they may be the last one the vote was waiting for.
  useEffect(() => {
    if (active) catchUp()
  }, [active, memberIds, catchUp])

  // For whoever has just got a new list. Settles once it's known what that means for the vote.
  const ask = useCallback(
    () =>
      new Promise((resolve) => {
        waitingRef.current.push(resolve)
        setTimeout(resolve, ANSWER_LIMIT_MS)
        catchUp()
      }),
    [catchUp],
  )

  // Only a reason to ask again. Not listened to before there's a vote, so a database without this feature is
  // never asked about a table it doesn't have.
  const exists = vote !== null
  useEffect(() => {
    if (!exists) return undefined
    const changes = { schema: 'public', table: 'place_ballots', filter: `group_id=eq.${groupId}` }
    const channel = supabase
      .channel(`place_ballots_${groupId}`)
      .on('postgres_changes', { event: 'INSERT', ...changes }, () => catchUp())
      .on('postgres_changes', { event: 'UPDATE', ...changes }, () => catchUp())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') catchUp()
      })
    return () => {
      supabase.removeChannel(channel)
    }
  }, [groupId, exists, catchUp])

  // The answer to a tap is how the vote stands afterwards, or null if it's over and there's a new one.
  async function send(request) {
    if (sending) return
    setSending(true)
    setError('')
    try {
      const answer = await request()
      tapsAnsweredRef.current += 1
      if (answer) show(answer)
      else catchUp()
    } catch (err) {
      console.error('Could not save a vote on a place:', err)
      setError("That didn't work. Check your signal, then try again.")
    } finally {
      setSending(false)
    }
  }

  // A new vote, or the answer, brings everyone back from the list, starting at the top.
  const stage = vote && `${vote.id} ${vote.chosen?.id ?? ''}`
  const browsing = stage !== null && listFor === stage
  useEffect(() => {
    if (stage) window.scrollTo(0, 0)
  }, [stage, browsing])

  const descriptions = usePlaceDescriptions(groupId, active && open ? vote.places : [])
  const { outcome, handleShare } = useShare(() => sendPlace(vote.chosen))

  return {
    vote, // see placeVoteData.js; null if there isn't one
    shown: browsing ? null : vote, // the same, but null while they're looking at the whole list
    stage,
    message: vote && describePlaceVote(vote, { startedAgain: vote.id !== firstId }),
    sending,
    error,
    ask,
    descriptions, // see usePlaceDescriptions.js
    handleVote: (placeId) => send(() => castPlaceVote(vote.id, placeId)),
    handleDecide: () => send(() => decidePlaceVote(vote.id)),
    handleBrowse: () => setListFor(stage),
    handleBack: () => setListFor(null),
    sent: outcome,
    chatText: vote?.chosen ? placeMessage(vote.chosen) : '',
    handleSend: handleShare,
  }
}
