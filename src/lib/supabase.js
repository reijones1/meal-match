import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to a .env.local file and restart the dev server.',
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Kept current for leaveGroupBeacon, which runs while the page is closing and can't await.
let accessToken = null
supabase.auth.onAuthStateChange((_event, session) => {
  accessToken = session?.access_token ?? null
})

export function getAccessToken() {
  return accessToken
}

// Gives this browser an anonymous identity the first time it creates or joins a group. Solo
// mode never calls this, so someone who's only browsing doesn't create an auth user.
export async function ensureSession() {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (session) return

  const { error } = await supabase.auth.signInAnonymously()
  if (error) throw error
}
