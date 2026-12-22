import { useEffect, useState } from 'react'
import { inviteLink, sendInvite } from '../../lib/invite'

const COPIED_NOTICE_MS = 5000

// The lobby's "Invite friends" button, for everyone in the group: the share menu on a phone, a copied
// link on a computer. Uses no database and no Google.
export function useInvite({ group }) {
  const link = inviteLink(group.room_code)
  const [outcome, setOutcome] = useState(null) // null | shared | copied | failed, from the last tap

  useEffect(() => {
    if (outcome !== 'copied') return undefined
    const timer = setTimeout(() => setOutcome(null), COPIED_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [outcome])

  async function handleInvite() {
    setOutcome(await sendInvite(link))
  }

  return { link, outcome, handleInvite }
}
