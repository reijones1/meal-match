import { useEffect, useState } from 'react'
import { fetchGroupSwipes } from '../../../lib/swipes'

// LAB ONLY. "3 of 4 said yes · Thai came second": counts from this round's swipes.
export function useVoteSummary({ group, winnerName }) {
  const [summary, setSummary] = useState(null)

  useEffect(() => {
    if (!group?.id || !winnerName) return undefined
    let cancelled = false
    fetchGroupSwipes(group.id)
      .then((rows) => {
        if (cancelled) return
        const voters = new Set(rows.map((r) => r.member_id))
        const yes = {}
        for (const r of rows) if (r.liked) yes[r.cuisine_name] = (yes[r.cuisine_name] ?? 0) + 1
        const runnerUp = Object.entries(yes)
          .filter(([name]) => name !== winnerName)
          .sort((a, b) => b[1] - a[1])[0]?.[0]
        setSummary({ yesCount: yes[winnerName] ?? 0, voterCount: voters.size, runnerUp: runnerUp ?? null })
      })
      .catch((err) => console.error('Could not load the vote summary:', err))
    return () => {
      cancelled = true
    }
  }, [group?.id, winnerName])

  return { summary }
}
