import { useEffect, useRef, useState } from 'react'
import { createAutocompleteSessionToken, fetchAddressSuggestions, resolveSuggestion } from '../../lib/autocomplete'
import { friendlyMessage } from '../../lib/friendlyMessage'

// "Adjust search area" by address: debounced suggestions, then applying the picked place.
export function useAddressSearch({ onApply }) {
  const [input, setInput] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [error, setError] = useState('')
  const tokenRef = useRef(null)

  useEffect(() => {
    createAutocompleteSessionToken().then((token) => {
      tokenRef.current = token
    })
  }, [])

  useEffect(() => {
    if (!input.trim()) {
      setSuggestions([])
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      fetchAddressSuggestions(input, tokenRef.current)
        .then((results) => {
          if (!cancelled) setSuggestions(results)
        })
        .catch(() => {
          if (!cancelled) setSuggestions([])
        })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [input])

  async function handlePick(suggestion) {
    setError('')
    try {
      const resolved = await resolveSuggestion(suggestion)
      if (!resolved) {
        setError(`Couldn't find "${suggestion.text}". Try being more specific.`)
        return
      }
      await onApply({ mode: 'manual', lat: resolved.lat, lng: resolved.lng, label: resolved.formattedAddress })
      tokenRef.current = await createAutocompleteSessionToken()
    } catch (err) {
      setError(friendlyMessage(err, 'Could not use that address. Please try again.'))
    }
  }

  return { input, setInput, suggestions, error, handlePick }
}
