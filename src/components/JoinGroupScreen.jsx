import { useState } from 'react'

// Shared by "Create a group" and "Join a group". Both ask for a name up front, because the
// database adds the person to the group in the same step that creates or joins it.
function JoinGroupScreen({ mode, onSubmit, onBack }) {
  const isJoin = mode === 'join'
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  const canSubmit = name.trim() && (!isJoin || code.trim())

  async function handleSubmit(event) {
    event.preventDefault()
    if (!canSubmit) return

    setChecking(true)
    setError('')
    try {
      await onSubmit({ roomCode: code.trim().toUpperCase(), displayName: name.trim() })
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      setChecking(false)
    }
  }

  return (
    <div className="screen">
      {checking && <div className="loading-bar" role="progressbar" aria-label={isJoin ? 'Joining the group' : 'Starting the group'} />}
      <h1>{isJoin ? 'Join a group' : 'Start a group'}</h1>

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

        {error && <p className="form-error">{error}</p>}

        <div className="actions">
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
