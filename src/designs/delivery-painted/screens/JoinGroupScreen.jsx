import ScreenHeading from './ScreenHeading'

// Start a group / Join a group. Form state and submitting live in core/hooks/useJoinForm.
// `inviteCode` is set when they came through an invite link, and so haven't seen the start page.

function JoinGroupScreen({
  onBack,
  inviteCode,
  isJoin,
  code,
  setCode,
  name,
  setName,
  error,
  checking,
  canSubmit,
  handleSubmit,
}) {
  return (
    <div className="screen">
      {checking && <div className="loading-bar" role="progressbar" aria-label={isJoin ? 'Joining the group' : 'Starting the group'} />}
      <ScreenHeading>{isJoin ? 'Join a group' : 'Start a group'}</ScreenHeading>
      {inviteCode && (
        <p className="subline">
          Your friends are deciding where to eat. Everyone swipes yes or no on different foods, and Dishagree finds what
          most of you fancy.
        </p>
      )}

      <form className="join-form" onSubmit={handleSubmit}>
        <label className="field">
          <span className="field-label">Your name</span>
          <input
            type="text"
            className="room-code-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="given-name"
            autoFocus
            maxLength={40}
          />
        </label>
        {isJoin && (
          <label className="field">
            <span className="field-label">Join code</span>
            <input
              type="text"
              className="room-code-input code-input"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={6}
            />
          </label>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="bottom-bar">
          <button type="submit" className="btn btn-primary" disabled={checking || !canSubmit}>
            {checking ? (isJoin ? 'Joining…' : 'Starting…') : isJoin ? 'Join group' : 'Start group'}
          </button>
          <button type="button" className="btn-text" onClick={onBack}>
            Back
          </button>
        </div>
      </form>
    </div>
  )
}

export default JoinGroupScreen
