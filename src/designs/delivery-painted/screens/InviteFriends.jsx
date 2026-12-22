import { ShareIcon } from './icons'

// Under the join code in the lobby. What tapping it does lives in core/hooks/useInvite.
function InviteFriends({ link, outcome, handleInvite }) {
  return (
    <div>
      <button type="button" className="btn btn-invite" onClick={handleInvite}>
        <ShareIcon /> Invite friends
      </button>
      {outcome === 'failed' ? (
        <p className="lobby-hint">
          Copy this link and send it: <span className="invite-link">{link}</span>
        </p>
      ) : (
        <p className="lobby-hint">
          <span role="status">{outcome === 'copied' && 'Link copied. Paste it into your group chat.'}</span>
          {outcome !== 'copied' && 'Or read out the code.'}
        </p>
      )}
    </div>
  )
}

export default InviteFriends
