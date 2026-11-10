import { useState } from 'react'

// Shared by "Create a group" and "Join a group". Both ask for a name up front, because the
// database adds the person to the group in the same step that creates or joins it.
export function useJoinForm({ mode, onSubmit }) {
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
