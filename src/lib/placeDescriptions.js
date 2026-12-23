import { supabase } from './supabase'

const TIMEOUT_MS = 35_000 // longer than the server waits for Gemini

// What Gemini says a restaurant in the group's vote is like, from its Google Maps reviews. Resolves to
// { text, sources: [{ name, url }] }, or { unavailable: 'limit' | 'none' }. Each call costs money and counts
// towards a daily limit, so ask once per place. Google's rules: show `text` word for word with its links straight
// after it, only to the person whose phone asked, and never save it. See supabase/functions/describe-place.
export async function fetchPlaceDescription(groupId, placeId) {
  const { data, error } = await supabase.functions.invoke('describe-place', {
    body: { groupId, placeId },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (error) throw error
  if (!data?.unavailable && !(data?.text && data.sources?.length)) throw new Error('Not an answer from describe-place')
  return data
}
