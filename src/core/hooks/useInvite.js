import { inviteLink, sendInvite } from '../../lib/invite'
import { useShare } from './useShare'

// The lobby's "Invite friends" button, for everyone in the group. Uses no database and no Google.
export function useInvite({ group }) {
  const link = inviteLink(group.room_code)
  const { outcome, handleShare } = useShare(() => sendInvite(link))
  return { link, outcome, handleInvite: handleShare }
}
