import { useEffect, useMemo, useRef, useState } from 'react'
import { moods } from '../../data/moods'
import { centroidOf } from '../../lib/distance'
import { CARD_TYPES, resolveDeckItems } from '../../lib/deck'
import { DEFAULT_RADIUS_MILES, fetchGroup, fetchGroupMembers, fetchLobbyLocations, startCuisineStage, updateMemberLocation } from '../../lib/groups'
import { buildCuisineDeck, chooseKeptMoods, getOffCuisines, getStep2Size, resolveMoodItems } from '../../lib/moodDeck'
import { getNearbyChecker, peekNearbyChecker } from '../../lib/nearbyCuisines'
import { fetchGroupSwipes, REACTIONS, recordSwipe } from '../../lib/swipes'
import { getCurrentPosition } from '../../lib/geolocation'
import { supabase } from '../../lib/supabase'

// How long the host's app waits for the nearby checks before building step 2 without them.
const CHECK_WAIT_MS = 6000

export function useGroupSwipe({ group, memberId, isHost, onAllFinished }) {
  // The host already picked the exact set of items when they started the session (see
  // LobbyScreen's handleStartSwiping) — this just looks up that same set by name and
  // shuffles the *order* locally, so every member votes on the same deck.
  const [deck, setDeck] = useState(null)
  const [deckError, setDeckError] = useState('')
  // True in the one rematch round after a draw, so designs can show which round this is.
  const [isRematch, setIsRematch] = useState(false)
  // Group rounds have two steps: 'moods' (everyone swipes the six moods), then 'cuisines'. null
  // for a single-deck round such as dishes.
  const [stage, setStage] = useState(null)
  const [keptMoodIds, setKeptMoodIds] = useState([])
  const [nearbyFiltered, setNearbyFiltered] = useState(false)
  // Bumped when the host starts step 2, to reload the deck and the votes for the new step.
  const [roundKey, setRoundKey] = useState(0)
  const startedAtRef = useRef(null)
  const [building, setBuilding] = useState(false)
  const [buildError, setBuildError] = useState('')
  const [buildAttempt, setBuildAttempt] = useState(0)
  const buildingRef = useRef(false)
  const allFinishedRef = useRef(false)
  const [index, setIndex] = useState(0)
  const isFinished = deck != null && index >= deck.length

  const [totalMembers, setTotalMembers] = useState(null)
  const [members, setMembers] = useState([]) // for the avatar row only
  const memberIdsRef = useRef(new Set())
  // { [memberId]: Set(cuisine_name) } — a member has "finished" once their set covers
  // every cuisine in the deck.
  const [swipesByMember, setSwipesByMember] = useState({})
  // { [cuisine_name]: Set(member_id) } — who's already said yes to each cuisine, purely for
  // the "N others already said yum!" tease while swiping (see teaseText below).
  const [likesByCuisine, setLikesByCuisine] = useState({})
  // Each person gets one Craving per round.
  const [cravingUsed, setCravingUsed] = useState(false)
  const [reactionsOn, setReactionsOn] = useState(true) // the host's setting

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const groupRow = await fetchGroup(group.id)
        const cardType = groupRow?.card_type || CARD_TYPES.CUISINES
        const names = groupRow?.deck_items ?? []
        const resolved =
          groupRow?.deck_stage === 'moods' ? resolveMoodItems(names) : await resolveDeckItems(cardType, names)
        if (cancelled) return

        startedAtRef.current = groupRow?.started_at ?? null
        setStage(groupRow?.deck_stage ?? null)
        setKeptMoodIds(groupRow?.kept_moods ?? [])
        setNearbyFiltered(Boolean(groupRow?.nearby_filtered))
        setReactionsOn(groupRow?.reactions_enabled !== false)
        setIsRematch(Boolean(groupRow?.is_rematch))
        setDeck(resolved)
      } catch (err) {
        if (!cancelled) setDeckError(err.message || 'Could not load the deck. Please try again.')
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [group.id, roundKey])

  // The host starting step 2 changes started_at on the group row. Move to the new deck: forget
  // step 1's votes and progress, then reload.
  useEffect(() => {
    const channel = supabase
      .channel(`groups_swipe_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${group.id}` },
        (payload) => {
          const next = payload.new
          if (!startedAtRef.current || !next.started_at || next.started_at === startedAtRef.current) return
          startedAtRef.current = next.started_at
          setDeck(null)
          setIndex(0)
          setSwipesByMember({})
          setLikesByCuisine({})
          setCravingUsed(false)
          allFinishedRef.current = false
          buildingRef.current = false
          setRoundKey((k) => k + 1)
        },
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id])

  useEffect(() => {
    fetchGroupMembers(group.id)
      .then((members) => {
        memberIdsRef.current = new Set(members.map((m) => m.id))
        setMembers(members)
        setTotalMembers(members.length)
      })
      .catch(() => {
        // Best-effort; the progress indicator just shows "Loading group…" if this fails.
      })
  }, [group.id])

  // Shares this device's location alongside voting, the same "just send it" way swipes
  // themselves are recorded — the group restaurant search (once a cuisine wins) needs every
  // participant's location, not just whoever happens to view the results screen first.
  // A denied/unavailable location just leaves this member's lat/lng null; the group search
  // still works from whoever else shared theirs (or the "Adjust search area" panel).
  useEffect(() => {
    getCurrentPosition()
      .then((coords) => updateMemberLocation(memberId, group.id, coords))
      .catch((err) => console.error('Could not share location with the group:', err))
  }, [memberId, group.id])

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const rows = await fetchGroupSwipes(group.id)
        if (cancelled) return
        const tally = {}
        const likes = {}
        for (const row of rows) {
          if (!tally[row.member_id]) tally[row.member_id] = new Set()
          tally[row.member_id].add(row.cuisine_name)
          if (row.liked) {
            if (!likes[row.cuisine_name]) likes[row.cuisine_name] = new Set()
            likes[row.cuisine_name].add(row.member_id)
          }
        }
        setSwipesByMember(tally)
        setLikesByCuisine(likes)
        setCravingUsed(rows.some((row) => row.member_id === memberId && row.reaction === REACTIONS.CRAVING))
      } catch (err) {
        console.error('Could not load existing swipes:', err)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [group.id, roundKey])

  useEffect(() => {
    const channel = supabase
      .channel(`swipes_${group.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'swipes', filter: `group_id=eq.${group.id}` },
        (payload) => {
          console.log('[realtime] swipes INSERT received:', payload.new)
          const row = payload.new
          setSwipesByMember((prev) => {
            const next = { ...prev }
            const existing = next[row.member_id] ?? new Set()
            const updated = new Set(existing)
            updated.add(row.cuisine_name)
            next[row.member_id] = updated
            return next
          })
          if (row.liked) {
            setLikesByCuisine((prev) => {
              const next = { ...prev }
              const existing = next[row.cuisine_name] ?? new Set()
              const updated = new Set(existing)
              updated.add(row.member_id)
              next[row.cuisine_name] = updated
              return next
            })
          }
        },
      )
      .on(
        // Someone who closes their tab mid-round is removed from the group, so without this
        // everyone else would wait forever for them to finish. DELETE events can't be filtered
        // by group, so this checks the id against who's in *this* group.
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'group_members' },
        (payload) => {
          if (!memberIdsRef.current.delete(payload.old.id)) return
          setTotalMembers(memberIdsRef.current.size)
          setSwipesByMember((prev) => {
            const next = { ...prev }
            delete next[payload.old.id]
            return next
          })
        },
      )
      .subscribe((status, err) => {
        console.log('[realtime] swipes subscription status:', status, err ?? '')
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [group.id])

  const finishedCount = useMemo(() => {
    if (deck == null) return 0
    return Object.values(swipesByMember).filter((cuisineSet) => cuisineSet.size >= deck.length).length
  }, [swipesByMember, deck])

  // Every member's client independently derives this from the same realtime-synced
  // swipe data, so there's no separate signal needed here — unlike "start swiping,"
  // this isn't a human decision, it's a fact that becomes true for everyone at once.
  const everyoneDone = deck != null && totalMembers != null && totalMembers > 0 && finishedCount === totalMembers
  useEffect(() => {
    // Finishing step 1 doesn't go to the results: the host builds step 2 below.
    if (everyoneDone && stage !== 'moods' && !allFinishedRef.current) {
      allFinishedRef.current = true
      onAllFinished()
    }
  }, [everyoneDone, stage, onAllFinished])

  // Host only: count the mood votes, choose which moods the group keeps, pick step 2's cuisines
  // and start it for everyone. Nobody else computes this, so everyone gets the same deck. If the
  // host leaves meanwhile, whoever becomes host runs it. Fails open: with no search centre, or if
  // Google can't be reached, the deck just isn't filtered by what's nearby.
  useEffect(() => {
    if (!everyoneDone || stage !== 'moods' || !isHost || buildingRef.current) return
    buildingRef.current = true
    let cancelled = false
    setBuilding(true)
    setBuildError('')
    async function buildStep2() {
      try {
        const rows = await fetchGroupSwipes(group.id)
        const { kept, others, mixed } = chooseKeptMoods(rows, totalMembers)

        let checker = peekNearbyChecker(group.id)
        if (!checker) {
          // This browser has no checks yet (the host's tab was reloaded, or the host changed).
          const locations = await fetchLobbyLocations(group.id).catch(() => [])
          if (locations.length) checker = getNearbyChecker(group.id, { center: centroidOf(locations), radiusMiles: DEFAULT_RADIUS_MILES })
        }
        if (checker) await Promise.race([checker.ready, new Promise((resolve) => setTimeout(resolve, CHECK_WAIT_MS))])

        const { deck: cuisineDeck, filtered } = await buildCuisineDeck({
          kept,
          others,
          mixed,
          size: getStep2Size(),
          offCuisines: getOffCuisines(),
          qualifies: checker?.usable ? (cuisine) => checker.qualifies(cuisine) : null,
        })
        await startCuisineStage(group.id, {
          deckItemNames: cuisineDeck.map((c) => c.name),
          keptMoods: kept,
          nearbyFiltered: filtered,
        })
      } catch (err) {
        console.error('Could not start step 2:', err)
        if (!cancelled) {
          setBuildError(err.message || 'Could not start step 2. Please try again.')
          buildingRef.current = false
        }
      } finally {
        if (!cancelled) setBuilding(false)
      }
    }
    buildStep2()
    return () => {
      cancelled = true
    }
    // totalMembers is read once, when everyone has finished; a later change mustn't start a second build.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [everyoneDone, stage, isHost, group.id, buildAttempt])

  function handleRetryStep2() {
    buildingRef.current = false
    setBuildAttempt((n) => n + 1)
  }

  // How many others already said yes to the card on screen — a light nod to the fact this is a
  // group session. Null when there's nothing to say; each design words it its own way.
  const teaseCount = useMemo(() => {
    if (deck == null || isFinished) return null
    const likers = likesByCuisine[deck[index].name]
    if (!likers) return null
    const count = [...likers].filter((id) => id !== memberId).length
    return count === 0 ? null : count
  }, [isFinished, deck, index, likesByCuisine, memberId])

  // `reaction` is 'craving' (a strong yes) or 'not_tonight' (a veto) from the extra buttons, otherwise null.
  function handleSwipe(direction, swipedItem, reaction = null) {
    const item = swipedItem ?? deck[index]
    setIndex((prev) => prev + 1)
    let known = Object.values(REACTIONS).includes(reaction) ? reaction : null
    if (known === REACTIONS.CRAVING) {
      if (cravingUsed) known = null // only one per round; this one is just a yes
      else setCravingUsed(true)
    }
    recordSwipe(group.id, memberId, item.name, direction === 'right', known).catch((err) => {
      console.error('Could not save swipe:', err)
      // Swiping continues locally either way — a dropped save just means this one
      // item won't count toward the group tally or, later, the final results.
    })
  }

  // Members still in the group (someone who leaves mid-round drops out), and whether each has
  // swiped every card.
  const presentMembers = members.filter((m) => memberIdsRef.current.has(m.id))
  const hasFinished = (id) => deck != null && (swipesByMember[id]?.size ?? 0) >= deck.length
  // Whether a member has already voted on the cuisine on screen (decks are shuffled per person).
  const hasVotedOnCurrent = (id) => deck != null && !isFinished && Boolean(swipesByMember[id]?.has(deck[index].name))

  return {
    deck,
    deckError,
    index,
    isFinished,
    totalMembers,
    presentMembers,
    hasFinished,
    hasVotedOnCurrent,
    finishedCount,
    teaseCount,
    // Step 1's moods are plain yes or no. Cuisines (step 2, or a single deck) can also be Craving or Not tonight.
    reactionsEnabled: stage !== 'moods' && reactionsOn,
    cravingAvailable: !cravingUsed,
    isRematch,
    // 1 or 2 while a group round has two steps (not in a rematch), otherwise null.
    step: isRematch ? null : stage === 'moods' ? 1 : stage === 'cuisines' ? 2 : null,
    keptMoods: keptMoodIds.map((id) => moods.find((m) => m.id === id)?.title).filter(Boolean),
    // Step 2 with no moods kept: nobody liked any, so it's a mix of everything.
    isMixedDeck: stage === 'cuisines' && keptMoodIds.length === 0,
    nearbyFiltered,
    choosingStep2: stage === 'moods' && everyoneDone,
    building,
    buildError,
    handleRetryStep2,
    handleSwipe,
  }
}
