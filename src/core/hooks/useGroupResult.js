import { useEffect, useRef, useState } from 'react'
import { CARD_TYPES, resolveDeckItems } from '../../lib/deck'
import { fetchGroup, fetchGroupMembers, leaveGroup, startRematchSession } from '../../lib/groups'
import { fetchGroupSwipes } from '../../lib/swipes'
import { recordSessionResult } from '../../lib/sessionResults'
import { computeMajorityResult, createGroupTally, fetchGroupTally, resolveGroupTally, skipRematch } from '../../lib/groupTallies'
import { supabase } from '../../lib/supabase'

export function useGroupResult({ group, memberId, isHost, onLeave, onStart }) {
  // The shared record every screen renders from — never derived locally except by
  // the host, whose one job is to compute it once and write it here.
  const [tally, setTally] = useState(null)
  const [groupRow, setGroupRow] = useState(null)
  const [resolvedItems, setResolvedItems] = useState(null)
  const [totalMembers, setTotalMembers] = useState(null)
  const [loading, setLoading] = useState(true)
  const [deciding, setDeciding] = useState(false)
  const [decideError, setDecideError] = useState('')
  const [rematching, setRematching] = useState(false)
  const [rematchError, setRematchError] = useState('')
  const hostComputedRef = useRef(false)
  const startedAtRef = useRef(undefined)

  const cardType = groupRow?.card_type || CARD_TYPES.CUISINES

  // Catch up on whatever's already there — covers a client mounting after the tally
  // (or even the final decision) was already written by someone else. Also need to know
  // which pool (cuisines or dishes) this round used, to resolve names back into full items.
  useEffect(() => {
    let cancelled = false
    Promise.all([fetchGroupTally(group.id), fetchGroup(group.id)])
      .then(([tallyRow, groupData]) => {
        if (cancelled) return
        setTally(tallyRow)
        setGroupRow(groupData)
        startedAtRef.current = groupData?.started_at
      })
      .catch((err) => console.error('Could not load group tally:', err))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [group.id])

  // Needed for the majority check below — "more than half the group" requires knowing
  // how big the group actually is.
  useEffect(() => {
    fetchGroupMembers(group.id)
      .then((members) => setTotalMembers(members.length))
      .catch((err) => console.error('Could not load group members:', err))
  }, [group.id])

  // Every screen transition (swiping done -> draw/tie-break -> final winner) comes from
  // this one subscription reacting to the shared row, never from local computation.
  useEffect(() => {
    const channel = supabase
      .channel(`group_tallies_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_tallies', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] group_tallies INSERT received:', payload.new)
          setTally(payload.new)
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'group_tallies', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] group_tallies UPDATE received:', payload.new)
          setTally(payload.new)
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] group_tallies subscription status:', status, err ?? '')
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id])

  // Mirrors LobbyScreen's own "groups started_at changed" subscription — the host
  // breaking the tie updates the same column the same way a fresh "Start swiping" does,
  // so everyone sitting on this results screen gets moved to the rematch round the same way.
  // Comparing against the round we're already in matters: every change to the group's search
  // settings is a `groups` UPDATE too, and those must not send people back to swiping.
  useEffect(() => {
    const channel = supabase
      .channel(`groups_results_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] groups UPDATE received (rematch):', payload.new)
          if (payload.new.started_at && payload.new.started_at !== startedAtRef.current) onStart(memberId)
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] groups (results) subscription status:', status, err ?? '')
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id, memberId, onStart])

  // Resolve the tally's candidate names into full items (with emoji/description) against
  // whichever pool this round actually used — cuisines and dishes share names with no
  // relation to each other, so this can't be assumed, it has to look at card_type.
  useEffect(() => {
    if (!tally || !groupRow) return
    if (tally.candidate_cuisines.length === 0) {
      setResolvedItems([])
      return
    }
    let cancelled = false
    resolveDeckItems(cardType, tally.candidate_cuisines)
      .then((items) => {
        if (!cancelled) setResolvedItems(items)
      })
      .catch((err) => console.error('Could not resolve result items:', err))
    return () => {
      cancelled = true
    }
  }, [tally, groupRow, cardType])

  // Only the host computes the tally from raw swipes and writes it. Non-host clients
  // never run this — they only ever render whatever the row above contains.
  useEffect(() => {
    if (!isHost || loading || tally || hostComputedRef.current || totalMembers == null) return
    hostComputedRef.current = true

    async function computeAndWrite() {
      try {
        const rows = await fetchGroupSwipes(group.id)
        const { topNames, winningCuisine } = computeMajorityResult(rows, totalMembers, groupRow?.deck_items)

        const row = await createGroupTally(group.id, topNames, winningCuisine)
        setTally(row)
        if (winningCuisine) {
          await recordSessionResult(group.id, winningCuisine)
        }
      } catch (err) {
        console.error('Could not compute/write group tally:', err)
      }
    }

    computeAndWrite()
  }, [isHost, loading, tally, group.id, totalMembers, groupRow])

  async function handleDecide(cuisine) {
    setDeciding(true)
    setDecideError('')
    try {
      const row = await resolveGroupTally(group.id, cuisine.name)
      setTally(row)
      await recordSessionResult(group.id, cuisine.name)
    } catch (err) {
      setDecideError(err.message || 'Could not save the result. Please try again.')
    } finally {
      setDeciding(false)
    }
  }

  async function handleBreakTie() {
    setRematching(true)
    setRematchError('')
    try {
      await startRematchSession(group.id, { cardType, deckItemNames: tally.candidate_cuisines })
      // Everyone else moves on once the `groups` UPDATE broadcasts; do it immediately
      // for the clicker too rather than waiting on our own round-trip.
      onStart(memberId)
    } catch (err) {
      setRematchError(err.message || 'Could not start the rematch. Please try again.')
      setRematching(false)
    }
  }

  async function handleSkipRematch() {
    setRematchError('')
    try {
      const row = await skipRematch(group.id)
      setTally(row)
    } catch (err) {
      setRematchError(err.message || 'Could not skip the rematch. Please try again.')
    }
  }

  async function handleBackHome() {
    try {
      if (memberId) await leaveGroup(memberId)
    } catch (err) {
      console.error('Could not remove group_members row:', err)
    } finally {
      onLeave()
    }
  }

  // Which state the results are in, for the screen to render:
  // loading | none-liked | winner | draw (rematch offered) | tiebreak (host picks).
  const ready = !loading && tally && groupRow && resolvedItems != null
  const winnerItem = ready && tally.winning_cuisine ? resolvedItems.find((item) => item.name === tally.winning_cuisine) : null
  const phase = !ready
    ? 'loading'
    : tally.candidate_cuisines.length === 0
      ? 'none-liked'
      : tally.winning_cuisine
        ? 'winner'
        : !groupRow.is_rematch && !tally.skip_rematch
          ? 'draw'
          : 'tiebreak'

  // resolvedItems is exactly the tally's candidate pool (the cuisines tied for the lead, or just
  // the winner). Marking them all "liked" lets the result screen's "also in the running" row show
  // the ones that didn't win, with no tracking beyond what group_tallies records.
  const winnerAnswers = {}
  if (resolvedItems) for (const item of resolvedItems) winnerAnswers[item.id] = true

  // "Just pick for us": the same as the host tapping a random one of the tied cuisines.
  function handlePickRandom() {
    handleDecide(resolvedItems[Math.floor(Math.random() * resolvedItems.length)])
  }

  return {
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
  }
}
