import { useEffect, useState } from 'react'

const COPIED_NOTICE_MS = 5000

// A button that hands something over to a chat. `send` does it, with share() from lib/share.js: the share menu
// on a phone, the clipboard on a computer. `outcome` is what became of the last tap: null | shared | copied | failed.
export function useShare(send) {
  const [outcome, setOutcome] = useState(null)

  useEffect(() => {
    if (outcome !== 'copied') return undefined
    const timer = setTimeout(() => setOutcome(null), COPIED_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [outcome])

  async function handleShare() {
    setOutcome(await send())
  }

  return { outcome, handleShare }
}
