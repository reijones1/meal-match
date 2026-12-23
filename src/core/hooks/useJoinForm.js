import { useState } from 'react'
import { friendlyMessage } from '../../lib/friendlyMessage'
import { INVITE_ERRORS } from '../../lib/invite'

// Shared by "Create a group" and "Join a group". Both ask for a name up front, because the
// database adds the person to the group in the same step that creates or joins it.
// `inviteCode` is set when they came through an invite link. The link isn't checked before they've
// given a name, because an address that says whether a code is real would help people guess codes.
export function useJoinForm({ mode, inviteCode = null, onSubmit }) {
  const isJoin = mode === 'join'
  const [code, setCode] = useState(inviteCode ?? '')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  const canSubmit = name.trim() && (!isJoin || code.trim())

  async function handleSubmit(event) {
    event.preventDefault()
    if (!canSubmit) return

    const roomCode = code.trim().toUpperCase()
    setChecking(true)
    setError('')
    try {
      await onSubmit({ roomCode, displayName: name.trim() })
    } catch (err) {
      const inviteError = roomCode === inviteCode ? INVITE_ERRORS[err.code] : null
      setError(inviteError || friendlyMessage(err, 'Something went wrong. Please try again.'))
      setChecking(false)
    }
  }

  return {
    isJoin,
    code,
    setCode,
    name,
    setName,
    error,
    checking,
    canSubmit,
    handleSubmit,
  }
}
