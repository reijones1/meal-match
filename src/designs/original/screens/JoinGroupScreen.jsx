// Create / join a group. Form state and submitting live in core/hooks/useJoinForm.

function JoinGroupScreen({
  onBack,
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
    <div className="join-screen">
      <h1 className="app-title">{isJoin ? 'Join a group' : 'Create a group'}</h1>

      <form className="join-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="room-code-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
          aria-label="Your name"
          autoFocus
          maxLength={40}
        />
        {isJoin && (
          <input
            type="text"
            className="room-code-input"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="Room code"
            aria-label="Room code"
            maxLength={6}
          />
        )}
        <button type="submit" className="btn btn-primary" disabled={checking || !canSubmit}>
          {checking ? (isJoin ? 'Joining…' : 'Creating…') : isJoin ? 'Join' : 'Create'}
        </button>
      </form>

      {error && <p className="form-error">{error}</p>}

      <button type="button" className="btn btn-restart" onClick={onBack}>
        Back
      </button>
    </div>
  )
}

export default JoinGroupScreen
