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
