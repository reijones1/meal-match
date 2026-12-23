import { useEffect, useRef, useState } from 'react'
import { unlessSame } from '../../lib/catchUp'
import { carryOnWithout, fetchQuietMembers, takeOverHosting } from '../../lib/groups'
import { useCatchUp, WAITING_MS } from './useCatchUp'

// How long the group waits for a quiet host before someone takes over. Hosts often finish first and let
// their phone lock, and look at it again when the others say they're done. It's worth waiting for them:
// the new host's phone has to repeat the Google checks behind step 2, and doesn't have the host's settings.
const HOST_GRACE_MS = 15000

// For any screen where the group is waiting for someone. A phone can go without a word (a flat battery,
// no signal, a tab that shuts too fast to say so), and then nothing else would ever end the wait.
//
//  - `waitingFor`: the ids of the people it's waiting for. Those who have gone quiet come back as
//    `quietPeople`, for the screen to offer to carry on without them. Nobody is dropped unless someone
//    taps that: the phone may only be locked, and the people in the room know which it is.
//  - `waitingForHost`: it's waiting for something only the host can do. If the host has gone quiet and
//    stays that way, this phone takes over. Nobody is asked, because the old host keeps their place and
//    their votes. useAppSession hears who the new host is from the database, like any change of host.
//  - `onGone(id)`: called when someone has been dropped from here, to stop counting them straight away.
export function useQuietPeople({ groupId, waitingFor = [], waitingForHost = false, onGone }) {
  const [quiet, setQuiet] = useState([])
  const [droppingId, setDroppingId] = useState(null)
  const [dropError, setDropError] = useState('')
  const waiting = waitingForHost || waitingFor.length > 0
  const hostQuietSinceRef = useRef(null) // first noticed while waiting for them

  const look = useCatchUp(
    async (signal) => {
      if (!waiting) return
      const people = await fetchQuietMembers(groupId)
      if (signal.aborted) return
      setQuiet(unlessSame(people))
      if (!waitingForHost || !people.some((p) => p.isHost)) {
        hostQuietSinceRef.current = null
        return
      }
      hostQuietSinceRef.current ??= Date.now()
      if (Date.now() - hostQuietSinceRef.current >= HOST_GRACE_MS) await takeOverHosting(groupId)
    },
    { everyMs: waiting ? WAITING_MS : null },
  )

  useEffect(() => {
    if (waiting) {
      look()
    } else {
      setQuiet([]) // out of date by the next time anyone waits
      setDropError('')
    }
  }, [waiting, look])

  useEffect(() => {
    hostQuietSinceRef.current = null
  }, [waitingForHost])

  async function handleCarryOn(id) {
    setDroppingId(id)
    setDropError('')
    try {
      // False means they came back just in time, or someone else tapped first. `look` finds out which.
      if (await carryOnWithout(id)) onGone?.(id)
      look()
    } catch (err) {
      console.error('Could not carry on without someone:', err)
      setDropError("That didn't work. Check your signal, then try again.")
    } finally {
      setDroppingId(null)
    }
  }

  const quietPeople = quiet.filter((p) => waitingFor.includes(p.id))
  return { quietPeople, droppingId, dropError: quietPeople.length > 0 ? dropError : '', handleCarryOn }
}
