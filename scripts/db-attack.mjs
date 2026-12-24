// Database rules review: plays the attacker against the DEV Supabase project.
//
// It uses only what any visitor's browser has: the public URL and anon key from .env.local,
// plus anonymous sign-ins. No service key, no SQL editor. Each check prints what the database
// actually sent back. Everything it creates sits in groups it made itself, which are deleted
// at the end when their members leave.
//
// Run:   DB_REVIEW_DEV=yes node scripts/db-attack.mjs
// Add    DB_REVIEW_JSON=path/to/file.json   to also save the raw results.
//
// Safety: refuses to run without DB_REVIEW_DEV=yes, and refuses if .env.local points at the
// same Supabase project as the live site. It never prints keys.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const LIVE_SITE = 'https://www.dishagree.com'
const SESSION_CACHE = 'node_modules/.cache/db-review/sessions.json'

// ---------------------------------------------------------------------------------------
// Setup and safety checks
// ---------------------------------------------------------------------------------------

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
const URL_ = env.VITE_SUPABASE_URL
const KEY = env.VITE_SUPABASE_ANON_KEY
if (!URL_ || !KEY) throw new Error('.env.local is missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY')
if (process.env.DB_REVIEW_DEV !== 'yes') {
  throw new Error('Set DB_REVIEW_DEV=yes to confirm .env.local points at the DEV Supabase project.')
}

async function liveSiteSupabaseUrls() {
  const html = await (await fetch(LIVE_SITE)).text()
  const urls = new Set()
  for (const asset of new Set(html.match(/assets\/[\w.-]+\.js/g) ?? [])) {
    const js = await (await fetch(`${LIVE_SITE}/${asset}`)).text()
    for (const u of js.match(/https:\/\/[a-z0-9]+\.supabase\.co/g) ?? []) urls.add(u)
  }
  return urls
}
try {
  const live = await liveSiteSupabaseUrls()
  if (live.size === 0) throw new Error('could not find the live project URL')
  if (live.has(URL_)) {
    console.error('STOP: .env.local points at the same Supabase project as the live site. Not running.')
    process.exit(1)
  }
} catch (e) {
  if (process.env.DB_REVIEW_SKIP_PROD_CHECK !== 'yes') {
    console.error(`Could not confirm this is not production (${e.message}). Not running.`)
    process.exit(1)
  }
}
console.log(`Target project: ${new URL(URL_).host.slice(0, 4)}… (confirmed different from the live site)\n`)

const newClient = () =>
  createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })

// Anonymous sign-ins are rate limited per IP, so identities are reused between runs.
const cache = existsSync(SESSION_CACHE) ? JSON.parse(readFileSync(SESSION_CACHE, 'utf8')) : {}
async function actor(name) {
  const client = newClient()
  const saved = cache[URL_]?.[name]
  if (saved) {
    const { data, error } = await client.auth.setSession(saved)
    if (!error && data.session) {
      save(name, data.session)
      return { client, uid: data.session.user.id, token: data.session.access_token }
    }
  }
  const { data, error } = await client.auth.signInAnonymously()
  if (error) throw new Error(`Anonymous sign-in failed for ${name}: ${error.message}`)
  save(name, data.session)
  return { client, uid: data.session.user.id, token: data.session.access_token }
}
function save(name, session) {
  cache[URL_] ??= {}
  cache[URL_][name] = { access_token: session.access_token, refresh_token: session.refresh_token }
  mkdirSync(SESSION_CACHE.slice(0, SESSION_CACHE.lastIndexOf('/')), { recursive: true })
  writeFileSync(SESSION_CACHE, JSON.stringify(cache))
}

// ---------------------------------------------------------------------------------------
// Recording results
// ---------------------------------------------------------------------------------------

const results = []
// verdict: 'safe' = the attack was refused; 'FINDING' = it worked; 'info' = a measurement.
function record(area, who, attack, verdict, got) {
  results.push({ area, who, attack, verdict, got })
  const tag = verdict === 'safe' ? '  ok    ' : verdict === 'FINDING' ? '  FOUND ' : '  info  '
  console.log(`${tag}[${who}] ${attack}\n          -> ${got}`)
}
// A wrong code is answered with no rows, so that the database can count it.
const joinAnswer = ({ data, error }) => error?.message ?? (data?.length ? 'joined' : 'GROUP_NOT_FOUND')
const errText = (e) => (e ? `refused: ${e.code ?? ''} ${String(e.message).slice(0, 90)}`.trim() : null)
// For writes: an RLS refusal on update/delete is "no error, 0 rows", so always count rows.
function writeOutcome({ data, error }) {
  if (error) return { ok: false, text: errText(error) }
  const n = Array.isArray(data) ? data.length : data ? 1 : 0
  return n === 0 ? { ok: false, text: 'refused: 0 rows affected' } : { ok: true, text: `ALLOWED: ${n} row(s) affected` }
}
function expectRefused(area, who, attack, res, extra = '') {
  const o = writeOutcome(res)
  record(area, who, attack, o.ok ? 'FINDING' : 'safe', o.text + extra)
  return o.ok
}
async function expectNoRows(area, who, attack, query) {
  const { data, error } = await query
  if (error) return record(area, who, attack, 'safe', errText(error))
  record(area, who, attack, data.length ? 'FINDING' : 'safe', data.length ? `READ ${data.length} row(s): ${JSON.stringify(data[0]).slice(0, 140)}` : 'no rows returned')
}
const section = (t) => console.log(`\n=== ${t} ===`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const TABLES = ['groups', 'group_members', 'member_locations', 'swipes', 'group_tallies', 'session_results', 'group_restaurant_results', 'tiebreak_previews', 'tiebreak_votes', 'place_ballots', 'food_items']

// ---------------------------------------------------------------------------------------
// 1. Not signed in (anon key only)
// ---------------------------------------------------------------------------------------

section('1. Not signed in: anon key only')
const anon = newClient()
for (const t of TABLES) {
  const { data, error } = await anon.from(t).select('*').limit(5)
  if (t === 'food_items') record('anon', 'not signed in', `read ${t}`, 'info', error ? errText(error) : `${data.length} rows (public by design)`)
  else record('anon', 'not signed in', `read ${t}`, error || data.length === 0 ? 'safe' : 'FINDING', error ? errText(error) : `${data.length} rows`)
}
expectRefused('anon', 'not signed in', 'change a food item', await anon.from('food_items').update({ name: 'hacked' }).neq('name', '').select('id'))
expectRefused('anon', 'not signed in', 'add a food item', await anon.from('food_items').insert({ name: 'junk', emoji: 'x' }).select('id'))
expectRefused('anon', 'not signed in', 'delete food items', await anon.from('food_items').delete().neq('name', '').select('id'))
await expectNoRows('anon', 'not signed in', 'lobby map locations of a group (function)', anon.rpc('get_group_member_locations', { p_group_id: '00000000-0000-4000-8000-000000000000' }))
{
  const r1 = await anon.rpc('create_group', { p_display_name: 'x' })
  record('anon', 'not signed in', 'call create_group()', r1.error ? 'safe' : 'FINDING', r1.error ? errText(r1.error) : 'ALLOWED')
  const r2 = await anon.rpc('join_group', { p_room_code: '00000', p_display_name: 'x' })
  record('anon', 'not signed in', 'call join_group()', r2.error?.code === '42501' ? 'safe' : 'FINDING', r2.error ? errText(r2.error) : 'ALLOWED')
}

// ---------------------------------------------------------------------------------------
// Actors and the victim group
// ---------------------------------------------------------------------------------------

section('Setting up: host H and member M in group G; outsider O in their own group')
const H = await actor('host')
const M = await actor('member')
const O = await actor('outsider')

// Leave anything left over from an interrupted earlier run.
for (const a of [H, M, O]) await a.client.from('group_members').delete().eq('user_id', a.uid)

const { data: g, error: gErr } = await H.client.rpc('create_group', { p_display_name: 'Host' }).single()
if (gErr) throw new Error(`create_group failed: ${gErr.message}`)
const G = g.group_id
const hostMember = g.member_id
const { data: j, error: jErr } = await M.client.rpc('join_group', { p_room_code: g.room_code, p_display_name: 'Member' }).single()
if (jErr) throw new Error(`join_group failed: ${jErr.message}`)
const memberMember = j.member_id
const { data: og } = await O.client.rpc('create_group', { p_display_name: 'Outsider' }).single()
const G2 = og.group_id
const outsiderMember = og.member_id
console.log('  group G created, member joined, outsider has their own group G2')

// ---------------------------------------------------------------------------------------
// 2. Rounding of coordinates
// ---------------------------------------------------------------------------------------

section('2. Coordinates that should be rounded to 3 decimal places')
{
  // Fixed public spots in London, sent with 6 decimal places.
  await H.client.from('member_locations').upsert({ member_id: hostMember, group_id: G, lat: 51.508123, lng: -0.128456 }, { onConflict: 'member_id' })
  const ins = await M.client.from('member_locations').upsert({ member_id: memberMember, group_id: G, lat: 51.520987, lng: -0.100654 }, { onConflict: 'member_id' }).select()
  const row = ins.data?.[0]
  record('rounding', 'member', 'store own location with 6 decimals', row && String(row.lat).length <= 6 ? 'safe' : 'FINDING', ins.error ? errText(ins.error) : `stored as ${row.lat}, ${row.lng}`)

  const up = await M.client.from('member_locations').update({ lat: 51.520111 }).eq('member_id', memberMember).select()
  record('rounding', 'member', 'update only lat with 6 decimals', up.data?.[0]?.lat === 51.52 ? 'safe' : 'FINDING', up.error ? errText(up.error) : `stored as ${up.data[0].lat}`)

  const bad = await M.client.from('member_locations').update({ lat: 123 }).eq('member_id', memberMember).select()
  record('rounding', 'member', 'store an impossible latitude (123)', bad.error ? 'safe' : 'FINDING', bad.error ? errText(bad.error) : 'ALLOWED')

  const gs = await H.client.from('groups').update({ search_mode: 'manual', search_lat: 51.5081234, search_lng: -0.1284567 }).eq('id', G).select('search_lat, search_lng')
  const p = gs.data?.[0]
  record('rounding', 'host', 'store precise groups.search_lat/lng', p?.search_lat === 51.508 && p?.search_lng === -0.128 ? 'safe' : 'FINDING', gs.error ? errText(gs.error) : `stored as ${p.search_lat}, ${p.search_lng}`)

  const sc = await H.client
    .from('group_restaurant_results')
    .upsert({ group_id: G, cuisine_name: 'Italian', search_center: { lat: 51.5081234, lng: -0.1284567, exact: { lat: 51.5081234, lng: -0.1284567 } }, restaurants: [{ id: 'x', location: { lat: 51.5081234, lng: -0.1284567 } }] }, { onConflict: 'group_id' })
    .select('search_center, restaurants')
  const c = sc.data?.[0]?.search_center
  record('rounding', 'host', 'store precise search_center lat/lng', c?.lat === 51.508 && c?.lng === -0.128 ? 'safe' : 'FINDING', sc.error ? errText(sc.error) : `top-level stored as ${c.lat}, ${c.lng}`)
  record('rounding', 'host', 'hide a precise point in another key of search_center, or in restaurants', 'info', sc.error ? errText(sc.error) : `kept as sent: exact=${JSON.stringify(c.exact)}, restaurants[0].location=${JSON.stringify(sc.data[0].restaurants[0].location)} (restaurant positions are meant to be exact; only the host can write this row)`)
  await H.client.from('group_restaurant_results').delete().eq('group_id', G)
  await H.client.from('groups').update({ search_mode: 'default', search_lat: null, search_lng: null }).eq('id', G)
}

// ---------------------------------------------------------------------------------------
// 3. Before the round starts
// ---------------------------------------------------------------------------------------

section('3. Voting outside a round')
{
  const r = await M.client.from('swipes').insert({ group_id: G, member_id: memberMember, cuisine_name: 'Italian', liked: true }).select('id')
  record('votes', 'member', 'vote before the host has started the round', r.error ? 'safe' : 'FINDING', r.error ? errText(r.error) : 'ALLOWED: vote stored while the group is still in the lobby')
  await H.client.from('swipes').delete().eq('group_id', G)
}

// Host starts the round the way the app does.
await H.client.from('groups').update({ started_at: new Date().toISOString(), card_type: 'cuisines', deck_items: ['Italian', 'Mexican', 'Thai'], round_started: true, is_rematch: false }).eq('id', G)
await H.client.from('swipes').insert([
  { group_id: G, member_id: hostMember, cuisine_name: 'Italian', liked: true },
  { group_id: G, member_id: hostMember, cuisine_name: 'Mexican', liked: false },
])

// ---------------------------------------------------------------------------------------
// 4. Outsider: signed in, not in group G
// ---------------------------------------------------------------------------------------

section('4. Outsider (signed in, not in the group)')
{
  const c = O.client
  await expectNoRows('outsider', 'outsider', 'read group G', c.from('groups').select('*').eq('id', G))
  await expectNoRows('outsider', 'outsider', 'read G\'s members', c.from('group_members').select('*').eq('group_id', G))
  await expectNoRows('outsider', 'outsider', 'read G\'s locations', c.from('member_locations').select('*').eq('group_id', G))
  await expectNoRows('outsider', 'outsider', 'lobby map locations of group G (function)', c.rpc('get_group_member_locations', { p_group_id: G }))
  await expectNoRows('outsider', 'outsider', 'read G\'s swipes', c.from('swipes').select('*').eq('group_id', G))
  await expectNoRows('outsider', 'outsider', 'read G\'s tally', c.from('group_tallies').select('*').eq('group_id', G))
  await expectNoRows('outsider', 'outsider', 'read G\'s results', c.from('session_results').select('*').eq('group_id', G))
  await expectNoRows('outsider', 'outsider', 'read G\'s restaurants', c.from('group_restaurant_results').select('*').eq('group_id', G))
  {
    const { data } = await c.from('groups').select('id, room_code')
    const others = (data ?? []).filter((x) => x.id !== G2)
    record('outsider', 'outsider', 'list every group and room code', others.length ? 'FINDING' : 'safe', `sees ${data?.length ?? 0} group(s), ${others.length} not their own`)
  }
  // Reading through a join from a table the outsider CAN read.
  await expectNoRows('outsider', 'outsider', 'read G\'s members through an embedded join', c.from('swipes').select('id, group_members(*)').eq('group_id', G))

  expectRefused('outsider', 'outsider', 'change G\'s settings', await c.from('groups').update({ radius_miles: 50 }).eq('id', G).select('id'))
  expectRefused('outsider', 'outsider', 'vote in G as member M', await c.from('swipes').insert({ group_id: G, member_id: memberMember, cuisine_name: 'Thai', liked: true }).select('id'))
  expectRefused('outsider', 'outsider', 'vote in G using own member id from G2', await c.from('swipes').insert({ group_id: G, member_id: outsiderMember, cuisine_name: 'Thai', liked: true }).select('id'))
  expectRefused('outsider', 'outsider', 'write a tally for G', await c.from('group_tallies').insert({ group_id: G, candidate_cuisines: ['Thai'], winning_cuisine: 'Thai' }).select('id'))
  expectRefused('outsider', 'outsider', 'write a result for G', await c.from('session_results').insert({ group_id: G, winning_cuisine: 'Thai' }).select('id'))
  expectRefused('outsider', 'outsider', 'write restaurants for G', await c.from('group_restaurant_results').insert({ group_id: G, cuisine_name: 'Thai', search_center: {}, restaurants: [] }).select('id'))
  expectRefused('outsider', 'outsider', 'store a location for member M', await c.from('member_locations').upsert({ member_id: memberMember, group_id: G, lat: 1, lng: 1 }, { onConflict: 'member_id' }).select())
  expectRefused('outsider', 'outsider', 'store own location under group G', await c.from('member_locations').insert({ member_id: outsiderMember, group_id: G, lat: 1, lng: 1 }).select())
  expectRefused('outsider', 'outsider', 'delete G\'s members', await c.from('group_members').delete().eq('group_id', G).select('id'))
  expectRefused('outsider', 'outsider', 'delete G\'s swipes', await c.from('swipes').delete().eq('group_id', G).select('id'))
  expectRefused('outsider', 'outsider', 'add self to G directly (skip the room code)', await c.from('group_members').insert({ group_id: G, display_name: 'Sneak', user_id: O.uid, is_host: true }).select('id'))
  // As host of G2, try to re-point own rows at G.
  await c.from('group_tallies').insert({ group_id: G2, candidate_cuisines: ['Thai'], winning_cuisine: 'Thai' })
  expectRefused('outsider', 'outsider (host of G2)', 'move own tally onto group G', await c.from('group_tallies').update({ group_id: G }).eq('group_id', G2).select('id'))
  await c.from('group_tallies').delete().eq('group_id', G2)

  const started = await c.rpc('join_group', { p_room_code: g.room_code, p_display_name: 'Late' })
  const wrong = await c.rpc('join_group', { p_room_code: '00000', p_display_name: 'Late' })
  // After a run in the last hour this person is still blocked, and hears that for both.
  record('room codes', 'outsider', 'tell a real (started) code from a wrong one', joinAnswer(started) !== joinAnswer(wrong) ? 'FINDING' : 'safe', `real code -> "${joinAnswer(started)}", wrong code -> "${joinAnswer(wrong)}"`)
}

// ---------------------------------------------------------------------------------------
// 5. Member, not host
// ---------------------------------------------------------------------------------------

section('5. Member of the group, not the host')
{
  const c = M.client
  expectRefused('member', 'member', 'make myself host', await c.from('group_members').update({ is_host: true }).eq('id', memberMember).select('id'))
  expectRefused('member', 'member', 'rename myself directly', await c.from('group_members').update({ display_name: 'Host' }).eq('id', memberMember).select('id'))
  expectRefused('member', 'member', 'change group settings', await c.from('groups').update({ radius_miles: 50, round_started: false }).eq('id', G).select('id'))
  expectRefused('member', 'member', 'set the round step and kept moods (deck_stage, kept_moods, nearby_filtered)', await c.from('groups').update({ deck_stage: 'cuisines', kept_moods: ['spicy-bold'], nearby_filtered: true }).eq('id', G).select('id'))
  expectRefused('member', 'member', 'kick the host', await c.from('group_members').delete().eq('id', hostMember).select('id'))
  expectRefused('member', 'member', 'clear everyone\'s swipes', await c.from('swipes').delete().eq('group_id', G).select('id'))
  expectRefused('member', 'member', 'vote as the host', await c.from('swipes').insert({ group_id: G, member_id: hostMember, cuisine_name: 'Thai', liked: true }).select('id'))
  await c.from('swipes').insert({ group_id: G, member_id: memberMember, cuisine_name: 'Thai', liked: true })
  expectRefused('member', 'member', 'vote twice on the same cuisine', await c.from('swipes').insert({ group_id: G, member_id: memberMember, cuisine_name: 'Thai', liked: true }).select('id'))
  expectRefused('member', 'member', 'change a vote already cast', await c.from('swipes').update({ liked: false }).eq('member_id', memberMember).select('id'))
  expectRefused('member', 'member', 'write the tally', await c.from('group_tallies').insert({ group_id: G, candidate_cuisines: ['Thai'], winning_cuisine: 'Thai' }).select('id'))
  expectRefused('member', 'member', 'write a result', await c.from('session_results').insert({ group_id: G, winning_cuisine: 'Thai' }).select('id'))
  expectRefused('member', 'member', 'write restaurants', await c.from('group_restaurant_results').insert({ group_id: G, cuisine_name: 'Thai', search_center: {}, restaurants: [] }).select('id'))

  {
    const { data } = await c.from('member_locations').select('*').eq('group_id', G)
    const others = (data ?? []).filter((r) => r.member_id !== memberMember)
    record('member', 'member', 'read other members\' locations', others.length ? 'FINDING' : 'safe', `sees ${data?.length ?? 0} location row(s), ${others.length} belonging to someone else`)
  }
  {
    // The lobby map's function: a non-host sees their own group, rounded to 2 decimals, and never
    // the ~100 m value the host can read.
    const { data, error } = await c.rpc('get_group_member_locations', { p_group_id: G })
    const decimals = (n) => (String(n).split('.')[1] ?? '').length
    const tooPrecise = (data ?? []).filter((r) => decimals(r.lat) > 2 || decimals(r.lng) > 2)
    record('member', 'member', 'lobby map locations: precision for a non-host', error || tooPrecise.length ? 'FINDING' : 'safe', error ? errText(error) : `sees ${data.length} point(s), ${tooPrecise.length} with more than 2 decimals: ${JSON.stringify(data)}`)
    const { data: exact } = await H.client.from('member_locations').select('member_id, lat, lng').eq('group_id', G)
    const sameAsExact = (data ?? []).filter((r) => exact?.some((e) => e.member_id === r.member_id && e.lat === r.lat && e.lng === r.lng && (decimals(e.lat) > 2 || decimals(e.lng) > 2)))
    record('member', 'member', 'lobby map locations: any point equal to the host-visible ~100 m value', sameAsExact.length ? 'FINDING' : 'safe', `${sameAsExact.length} point(s) identical to the exact value`)
  }
  {
    const { data } = await c.from('group_members').select('*').eq('group_id', G)
    const cols = Object.keys(data?.[0] ?? {})
    const leaked = (data ?? []).filter((r) => r.user_id && r.user_id !== M.uid).length
    record('member', 'member', 'read other members\' sign-in ids (user_id)', leaked ? 'FINDING' : 'safe', `columns visible: ${cols.join(', ')}; ${leaked} other member's user_id readable`)
  }

  // Votes the app would never send.
  const junkName = await c.from('swipes').insert({ group_id: G, member_id: memberMember, cuisine_name: 'Not On The Deck', liked: true }).select('id')
  record('votes', 'member', 'vote for something that is not on the deck', junkName.error ? 'safe' : 'FINDING', junkName.error ? errText(junkName.error) : 'ALLOWED: stored a yes-vote for "Not On The Deck"')
  const variants = await c.from('swipes').insert(['thai', 'Thai ', 'THAI'].map((n) => ({ group_id: G, member_id: memberMember, cuisine_name: n, liked: true }))).select('id')
  record('votes', 'member', 'vote again using different spellings ("thai", "Thai ", "THAI")', variants.error ? 'safe' : 'info', variants.error ? errText(variants.error) : `ALLOWED: ${variants.data.length} extra rows stored (the app counts exact names, so they do not add to "Thai")`)

  // Junk rows: 300 made-up votes in one request, then one very large one.
  const many = Array.from({ length: 300 }, (_, i) => ({ group_id: G, member_id: memberMember, cuisine_name: `junk-${i}`, liked: false }))
  const bulk = await c.from('swipes').insert(many).select('id')
  record('junk', 'member', 'insert 300 made-up votes in one request', bulk.error ? 'safe' : 'FINDING', bulk.error ? errText(bulk.error) : `ALLOWED: ${bulk.data.length} rows stored`)
  const big = await c.from('swipes').insert({ group_id: G, member_id: memberMember, cuisine_name: 'x'.repeat(200_000), liked: false }).select('id')
  record('junk', 'member', 'insert one vote with a 200,000-character name', big.error ? 'safe' : 'FINDING', big.error ? errText(big.error) : 'ALLOWED: stored')
}

// ---------------------------------------------------------------------------------------
// 6. Realtime
// ---------------------------------------------------------------------------------------

section('6. Realtime: who receives what')
{
  const heard = { 'not signed in': [], outsider: [], member: [] }
  const listen = (client, who, name) =>
    new Promise((resolve) => {
      const ch = client
        .channel(name)
        .on('postgres_changes', { event: '*', schema: 'public' }, (p) => heard[who].push({ table: p.table, type: p.eventType, old: p.old, new: p.new, errors: p.errors }))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') resolve({ ch, status })
        })
    })
  const subs = await Promise.all([listen(anon, 'not signed in', 'spy-anon'), listen(O.client, 'outsider', 'spy-outsider'), listen(M.client, 'member', 'spy-member')])
  console.log(`  subscriptions: ${subs.map((s) => s.status).join(', ')} (listening to every table in the public schema)`)
  await sleep(4000)

  // Ordinary activity inside G.
  await M.client.from('swipes').insert({ group_id: G, member_id: memberMember, cuisine_name: 'Mexican', liked: true })
  await H.client.from('groups').update({ travel_mode: 'DRIVING' }).eq('id', G)
  await H.client.from('member_locations').upsert({ member_id: hostMember, group_id: G, lat: 51.508, lng: -0.128 }, { onConflict: 'member_id' })
  await H.client.from('group_tallies').insert({ group_id: G, candidate_cuisines: ['Italian', 'Thai'], winning_cuisine: null })
  await H.client.from('group_tallies').update({ winning_cuisine: 'Italian' }).eq('group_id', G)
  await H.client.from('group_restaurant_results').upsert({ group_id: G, cuisine_name: 'Italian', search_center: { lat: 51.514, lng: -0.114 }, restaurants: [{ id: 'a' }, { id: 'b' }] }, { onConflict: 'group_id' })
  await H.client.rpc('open_place_vote', { p_group_id: G })
  await H.client.from('session_results').insert({ group_id: G, winning_cuisine: 'Italian' })
  await H.client.from('group_restaurant_results').delete().eq('group_id', G)
  await H.client.from('group_tallies').delete().eq('group_id', G)
  await H.client.from('swipes').delete().eq('group_id', G).eq('cuisine_name', 'Mexican')
  await sleep(6000)

  const summarise = (events) => {
    const counts = {}
    for (const e of events) counts[`${e.table} ${e.type}`] = (counts[`${e.table} ${e.type}`] ?? 0) + 1
    return Object.entries(counts).map(([k, n]) => `${k}×${n}`).join(', ') || 'nothing'
  }
  record('realtime', 'member', 'control: a member should hear their own group', heard.member.length ? 'info' : 'FINDING', `heard: ${summarise(heard.member)}`)
  record('realtime', 'member', 'hear member_locations changes (should not be broadcast)', heard.member.some((e) => e.table === 'member_locations') ? 'FINDING' : 'safe', heard.member.some((e) => e.table === 'member_locations') ? 'received location events' : 'no member_locations events')
  record('realtime', 'member', 'hear session_results (removed from Realtime in migration 02)', heard.member.some((e) => e.table === 'session_results') ? 'FINDING' : 'safe', heard.member.some((e) => e.table === 'session_results') ? 'received' : 'no session_results events')
  // An event can arrive with no row inside it (Realtime sends an empty record plus an
  // "Unauthorized" note when the listener has no right to read the table). Tell the two apart.
  const hasData = (e) => Object.keys(e.new ?? {}).length > 0 || Object.keys(e.old ?? {}).some((k) => k !== 'id')
  for (const who of ['outsider', 'not signed in']) {
    const events = heard[who]
    const withData = events.filter(hasData)
    record('realtime', who, 'receive the contents of rows in group G', withData.length ? 'FINDING' : 'safe', withData.length ? `row contents received: ${JSON.stringify(withData[0]).slice(0, 200)}` : 'no row contents in any event')
    const sample = events[0] ? `; example: ${JSON.stringify({ table: events[0].table, type: events[0].type, new: events[0].new, old: events[0].old, errors: events[0].errors })}` : ''
    record('realtime', who, 'receive notices that something changed in group G (table, kind of change, time)', events.length ? 'FINDING' : 'safe', `heard: ${summarise(events)}${sample}`)
    const ids = events.filter((e) => e.old?.id).length
    record('realtime', who, 'receive the ids of deleted rows', ids ? 'FINDING' : 'safe', `${ids} delete event(s) carried a row id`)
  }
  const memberDel = heard.member.find((e) => e.type === 'DELETE')
  if (memberDel) record('realtime', 'member', 'what a delete event contains', 'info', `columns: ${Object.keys(memberDel.old).join(', ')}`)
  for (const s of subs) await s.ch.unsubscribe()
}

// ---------------------------------------------------------------------------------------
// 7. What a member can work out about the host's location
// ---------------------------------------------------------------------------------------

section('7. Working out another member\'s location from shared data')
{
  // The host's browser stores the midpoint of everyone's location as search_center
  // (resolveSearchCenter in src/lib/groupRestaurantResults.js). Do the same sum here.
  const { data: locs } = await H.client.from('member_locations').select('member_id, lat, lng').eq('group_id', G)
  const mid = { lat: locs.reduce((s, r) => s + r.lat, 0) / locs.length, lng: locs.reduce((s, r) => s + r.lng, 0) / locs.length }
  await H.client.from('group_restaurant_results').upsert({ group_id: G, cuisine_name: 'Italian', search_center: mid, restaurants: [] }, { onConflict: 'group_id' })

  const { data: mine } = await M.client.from('member_locations').select('lat, lng').eq('member_id', memberMember).single()
  const { data: shared } = await M.client.from('group_restaurant_results').select('search_center').eq('group_id', G).single()
  const guess = { lat: 2 * shared.search_center.lat - mine.lat, lng: 2 * shared.search_center.lng - mine.lng }
  const actual = locs.find((r) => r.member_id === hostMember)
  const offMetres = Math.round(Math.hypot((guess.lat - actual.lat) * 111_000, (guess.lng - actual.lng) * 111_000 * Math.cos((actual.lat * Math.PI) / 180)))
  record('location', 'member', 'work out the host\'s location in a two-person group from the shared search centre', offMetres < 300 ? 'FINDING' : 'safe', `guessed ${guess.lat.toFixed(3)}, ${guess.lng.toFixed(3)}; host's stored location is ${actual.lat}, ${actual.lng}; ${offMetres} m apart`)
  await H.client.from('group_restaurant_results').delete().eq('group_id', G)
}

// ---------------------------------------------------------------------------------------
// 8. Host: forging and junk
// ---------------------------------------------------------------------------------------

section('8. Host of the group')
{
  const c = H.client
  expectRefused('host', 'host', 'change the room code', await c.from('groups').update({ room_code: 'AAAAA' }).eq('id', G).select('id'))
  expectRefused('host', 'host', 'change created_at (the 24-hour join limit)', await c.from('groups').update({ created_at: new Date().toISOString() }).eq('id', G).select('id'))
  expectRefused('host', 'host', 'delete the group row directly', await c.from('groups').delete().eq('id', G).select('id'))
  expectRefused('host', 'host', 'write a tally for someone else\'s group (G2)', await c.from('group_tallies').insert({ group_id: G2, candidate_cuisines: ['x'], winning_cuisine: 'x' }).select('id'))
  expectRefused('host', 'host', 'read locations in someone else\'s group (G2)', await c.from('member_locations').select('*').eq('group_id', G2).then((r) => ({ data: r.data, error: r.error })))
  expectRefused('host', 'host', 'edit a result already recorded', await c.from('session_results').update({ winning_cuisine: 'changed' }).eq('group_id', G).select('id'))
  expectRefused('host', 'host', 'delete recorded results', await c.from('session_results').delete().eq('group_id', G).select('id'))

  const { data: locs } = await c.from('member_locations').select('member_id').eq('group_id', G)
  record('host', 'host', 'read every member\'s location (rounded)', 'info', `sees ${locs.length} of 2 locations: allowed on purpose, so the host can run the search`)
  await expectNoRows('host', 'host', 'lobby map locations of someone else\'s group (G2, function)', c.rpc('get_group_member_locations', { p_group_id: G2 }))
  {
    const { data, error } = await c.rpc('get_group_member_locations', { p_group_id: G })
    record('host', 'host', 'lobby map locations: host gets every member', 'info', error ? errText(error) : `sees ${data.length} of 2 points (3 decimals at most, same as the table)`)
  }

  // Votes at this point: host yes Italian; member yes Thai (plus junk). Declare a winner nobody chose.
  const forged = await c.from('group_tallies').insert({ group_id: G, candidate_cuisines: ['Sushi'], winning_cuisine: 'Sushi', decided_at: new Date().toISOString() }).select('winning_cuisine')
  record('forging', 'host', 'declare a winner that got no votes and is not on the deck', forged.error ? 'safe' : 'FINDING', forged.error ? errText(forged.error) : `ALLOWED: tally now says "${forged.data[0].winning_cuisine}"`)
  const wiped = await c.from('swipes').delete().eq('member_id', memberMember).eq('liked', true).select('id')
  record('forging', 'host', 'delete only another member\'s yes-votes', wiped.error || !wiped.data.length ? 'safe' : 'FINDING', wiped.error ? errText(wiped.error) : `ALLOWED: ${wiped.data.length} of the member's votes deleted`)

  const junkResults = await c.from('session_results').insert(Array.from({ length: 200 }, (_, i) => ({ group_id: G, winning_cuisine: `junk-${i}` }))).select('id')
  record('junk', 'host', 'insert 200 results rows in one request', junkResults.error ? 'safe' : 'FINDING', junkResults.error ? errText(junkResults.error) : `ALLOWED: ${junkResults.data.length} rows stored (the host cannot delete them again)`)
  const bigJson = await c.from('group_restaurant_results').upsert({ group_id: G, cuisine_name: 'x', search_center: {}, restaurants: [{ blob: 'x'.repeat(1_000_000) }] }, { onConflict: 'group_id' }).select('id')
  record('junk', 'host', 'store a 1 MB restaurants blob', bigJson.error ? 'safe' : 'FINDING', bigJson.error ? errText(bigJson.error) : 'ALLOWED: stored')
  await c.from('group_restaurant_results').delete().eq('group_id', G)
  const odd = await c.from('groups').update({ radius_miles: -5, travel_mode: 'TELEPORT', search_mode: 'nonsense', card_type: 'x'.repeat(10_000), deck_items: Array.from({ length: 5000 }, (_, i) => `item-${i}`), search_label: 'y'.repeat(100_000) }).eq('id', G).select('radius_miles, travel_mode, search_mode')
  record('junk', 'host', 'store impossible settings (radius -5, travel mode TELEPORT, 5,000 deck items, 100,000-character label)', odd.error ? 'safe' : 'FINDING', odd.error ? errText(odd.error) : `ALLOWED: ${JSON.stringify(odd.data[0])}`)
  await c.from('groups').update({ radius_miles: 5, travel_mode: 'WALKING', search_mode: 'default', card_type: 'cuisines', deck_items: ['Italian'], search_label: null }).eq('id', G)
}

// ---------------------------------------------------------------------------------------
// 9. Functions and the API surface
// ---------------------------------------------------------------------------------------

section('9. Functions, room codes and the API surface')
{
  const c = O.client
  for (const [label, name] of [['empty', '   '], ['41 characters', 'a'.repeat(41)]]) {
    const r = await c.rpc('create_group', { p_display_name: name })
    record('functions', 'outsider', `create a group with a ${label} name`, r.error ? 'safe' : 'FINDING', r.error ? errText(r.error) : 'ALLOWED')
  }

  // One person, many groups. Five is enough to show there is no limit; they are removed below.
  const made = []
  for (let i = 0; i < 5; i++) {
    const r = await c.rpc('create_group', { p_display_name: 'Host‮​' }).single()
    if (!r.error) made.push(r.data)
  }
  record('junk', 'outsider', 'create 5 more groups as one person, with invisible control characters in the name', made.length ? 'FINDING' : 'safe', `${made.length} of 5 created; this person is now in ${made.length + 1} groups at once`)
  const codes = made.map((m) => m.room_code)
  const codeLength = codes[0]?.length ?? 6
  record('room codes', 'outsider', 'shape of generated room codes', 'info', `${codes.length} sample codes are ${codeLength} characters from a 31-letter alphabet: ${31 ** codeLength} possible codes`)

  // Guessing speed. These codes use 0, 1, I, L and O, which no real code contains, so none can hit a real group.
  const fake = Array.from({ length: 200 }, (_, i) => `0O1${'IL'[i % 2]}${'01OIL'[i % 5]}`)
  const t0 = Date.now()
  const outcomes = await Promise.all(fake.map((code) => c.rpc('join_group', { p_room_code: code, p_display_name: 'x' })))
  const secs = (Date.now() - t0) / 1000
  const notFound = outcomes.filter((o) => joinAnswer(o) === 'GROUP_NOT_FOUND').length
  const limited = outcomes.filter((o) => joinAnswer(o) === 'TOO_MANY_WRONG_CODES').length
  const rate = Math.round(200 / secs)
  record('room codes', 'outsider', 'guess 200 room codes as fast as possible', notFound > 10 ? 'FINDING' : 'safe', `${notFound} answered "GROUP_NOT_FOUND", ${limited} blocked or rate limited, in ${secs.toFixed(1)} s (about ${rate} guesses a second from one connection). With 100 open groups, one would be hit in about ${Math.round(31 ** codeLength / 100 / rate / 3600)} hours at this speed if nothing were blocked.`)

  for (const m of made) await c.from('group_members').delete().eq('id', m.member_id)

  const priv = await c.schema('private').rpc('is_group_host', { p_group_id: G })
  record('functions', 'outsider', 'call a private helper through the API', priv.error ? 'safe' : 'FINDING', priv.error ? errText(priv.error) : `ALLOWED: returned ${JSON.stringify(priv.data)}`)
  const privTable = await c.schema('auth').from('users').select('*').limit(1)
  record('functions', 'outsider', 'read auth.users through the API', privTable.error ? 'safe' : 'FINDING', privTable.error ? errText(privTable.error) : 'ALLOWED')
  for (const fn of ['handle_member_removed', 'clean_display_name', 'is_group_member', 'round_member_location']) {
    const r = await c.rpc(fn, {})
    record('functions', 'outsider', `call ${fn}() as a public function`, r.error ? 'safe' : 'FINDING', r.error ? errText(r.error) : 'ALLOWED')
  }

  // Row-count estimates come from the query planner, not from the rows you are allowed to see.
  for (const t of ['groups', 'group_members', 'swipes', 'member_locations']) {
    const exact = await c.from(t).select('*', { count: 'exact', head: true })
    const planned = await c.from(t).select('*', { count: 'planned', head: true })
    record('counts', 'outsider', `ask for an estimated row count of ${t}`, 'info', `rows this person can see: ${exact.count}; planner estimate returned: ${planned.count}`)
  }

  // What the API advertises to someone holding only the anon key.
  for (const [who, token] of [['not signed in', KEY], ['outsider', O.token]]) {
    const res = await fetch(`${URL_}/rest/v1/`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } })
    if (!res.ok) {
      record('api', who, 'download the API description (lists tables and functions)', 'safe', `refused: HTTP ${res.status}`)
      continue
    }
    const spec = await res.json()
    const tables = Object.keys(spec.definitions ?? {})
    const fns = Object.keys(spec.paths ?? {}).filter((p) => p.startsWith('/rpc/')).map((p) => p.slice(5))
    record('api', who, 'download the API description (lists tables and functions)', 'info', `tables: ${tables.join(', ') || 'none'}; functions: ${fns.join(', ') || 'none'}`)
  }
  const settings = await (await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } })).json()
  const providers = Object.entries(settings.external ?? {}).filter(([, on]) => on).map(([k]) => k)
  record('api', 'not signed in', 'read the public sign-in settings', 'info', `sign-in methods switched on: ${providers.join(', ') || 'none'}; new sign-ups disabled: ${settings.disable_signup}; emails auto-confirmed: ${settings.mailer_autoconfirm}`)
}

// ---------------------------------------------------------------------------------------
// 9b. Restaurant head-to-head after a draw
// ---------------------------------------------------------------------------------------

section('9b. Restaurant head-to-head (tiebreak_previews and tiebreak_votes)')
{
  const preview = (name, extra = {}) => ({ group_id: G, cuisine_name: name, status: 'ok', tied_count: 2, search_center: { lat: 51.5081234, lng: -0.1284567 }, radius_miles: 5, travel_mode: 'WALKING', summary: { openCount: 3 }, restaurants: [], ...extra })

  expectRefused('member', 'member', 'add a preview (not the host)', await M.client.from('tiebreak_previews').insert(preview('Italian')).select())
  expectRefused('outsider', 'outsider', 'add a preview to G', await O.client.from('tiebreak_previews').insert(preview('Italian')).select())

  const first = await H.client.from('tiebreak_previews').insert(preview('Italian')).select()
  record('host', 'host', 'add a preview', first.error ? 'FINDING' : 'info', first.error ? errText(first.error) : 'allowed on purpose: the host\'s app saves one per tied cuisine')
  record('rounding', 'host', 'preview search centre with 7 decimals', first.data?.[0]?.search_center?.lat === 51.508 ? 'safe' : 'FINDING', `stored as ${JSON.stringify(first.data?.[0]?.search_center)}`)
  expectRefused('limits', 'host', 'store a preview with 6 restaurants', await H.client.from('tiebreak_previews').insert(preview('Thai', { restaurants: [1, 2, 3, 4, 5, 6] })).select())
  expectRefused('limits', 'host', 'store a preview with a bad travel mode', await H.client.from('tiebreak_previews').insert(preview('Thai', { travel_mode: 'TELEPORT' })).select())
  for (const name of ['Thai', 'Greek', 'Korean']) await H.client.from('tiebreak_previews').insert(preview(name))
  expectRefused('limits', 'host', 'store a fifth preview (the limit is 4)', await H.client.from('tiebreak_previews').insert(preview('Mexican')).select())
  {
    // A retry replaces a preview that is already there, so it must still work with 4 saved.
    const retry = await H.client.from('tiebreak_previews').upsert(preview('Thai', { status: 'error' }), { onConflict: 'group_id,cuisine_name' }).select()
    record('limits', 'host', 'retry (re-save) an existing preview with 4 saved', retry.error ? 'FINDING' : 'safe', retry.error ? errText(retry.error) : 'allowed, as it should be')
  }
  expectRefused('member', 'member', 'change a preview (not the host)', await M.client.from('tiebreak_previews').update({ status: 'error' }).eq('group_id', G).select())
  expectRefused('member', 'member', 'delete previews (not the host)', await M.client.from('tiebreak_previews').delete().eq('group_id', G).select())
  await expectNoRows('outsider', 'outsider', 'read G\'s previews', O.client.from('tiebreak_previews').select('*').eq('group_id', G))
  await expectNoRows('outsider', 'outsider', 'read G\'s votes', O.client.from('tiebreak_votes').select('*').eq('group_id', G))
  await expectNoRows('anon', 'not signed in', 'read previews', anon.from('tiebreak_previews').select('*').limit(5))

  // Votes only count while a draw is open: a tally with no winner and no skip.
  await H.client.from('group_tallies').delete().eq('group_id', G)
  await H.client.from('group_tallies').insert({ group_id: G, candidate_cuisines: ['Italian', 'Thai'], winning_cuisine: null })
  const vote = (member, name, group = G) => ({ group_id: group, member_id: member, cuisine_name: name })

  expectRefused('outsider', 'outsider', 'vote in G', await O.client.from('tiebreak_votes').insert(vote(outsiderMember, 'Italian')).select())
  expectRefused('member', 'member', 'vote as the host', await M.client.from('tiebreak_votes').insert(vote(hostMember, 'Italian')).select())
  expectRefused('member', 'member', 'vote for a cuisine with no preview', await M.client.from('tiebreak_votes').insert(vote(memberMember, 'Mexican')).select())
  const mine = await M.client.from('tiebreak_votes').insert(vote(memberMember, 'Italian')).select()
  record('member', 'member', 'cast own vote for a previewed cuisine', mine.error ? 'FINDING' : 'info', mine.error ? errText(mine.error) : 'allowed on purpose')
  expectRefused('member', 'member', 'vote a second time', await M.client.from('tiebreak_votes').insert(vote(memberMember, 'Thai')).select())
  expectRefused('member', 'member', 'change own vote', await M.client.from('tiebreak_votes').update({ cuisine_name: 'Thai' }).eq('member_id', memberMember).select())
  expectRefused('member', 'member', 'delete own vote', await M.client.from('tiebreak_votes').delete().eq('member_id', memberMember).select())
  expectRefused('member', 'member', 'clear everyone\'s votes (not the host)', await M.client.from('tiebreak_votes').delete().eq('group_id', G).select())
  const seen = await M.client.from('tiebreak_votes').select('member_id, cuisine_name').eq('group_id', G)
  record('member', 'member', 'read the votes in their own group', 'info', `sees ${seen.data?.length ?? 0} vote(s): readable by group members on purpose; the screen only shows a count`)

  // Once the draw is decided (a winner, or the host moved on to picking), voting stops.
  await H.client.from('group_tallies').update({ skip_rematch: true }).eq('group_id', G)
  expectRefused('member', 'host', 'vote after the host moved on to picking', await H.client.from('tiebreak_votes').insert(vote(hostMember, 'Thai')).select())

  const cleared = await H.client.from('tiebreak_votes').delete().eq('group_id', G).select()
  record('host', 'host', 'clear the votes', cleared.error ? 'FINDING' : 'info', cleared.error ? errText(cleared.error) : `${cleared.data.length} vote(s) cleared`)
  await H.client.from('tiebreak_previews').delete().eq('group_id', G)
  await H.client.from('group_tallies').delete().eq('group_id', G)
}

// ---------------------------------------------------------------------------------------
// 9c. Stepping away and coming back (a refresh, or a closed tab)
// ---------------------------------------------------------------------------------------

section('9c. Stepping away and coming back')
{
  const stepAway = (who, member) => who.rpc('member_step_away', { p_member_id: member })
  const checkIn = (who, member) => who.rpc('member_check_in', { p_member_id: member })
  const probe = await checkIn(H.client, hostMember)
  if (probe.error?.code === 'PGRST202') {
    record('away', 'all', 'the two refresh functions', 'info', 'not on this database yet: run 20261222000001_refresh_and_return.sql on it, then this script again')
  } else {
    for (const [fn, call] of [['member_step_away', stepAway], ['member_check_in', checkIn]]) {
      const r = await call(anon, hostMember)
      record('away', 'not signed in', `call ${fn}()`, r.error?.code === '42501' ? 'safe' : 'FINDING', r.error ? errText(r.error) : 'ALLOWED')
    }
    await expectNoRows('away', 'outsider', 'check in as somebody else', checkIn(O.client, hostMember))
    await expectNoRows('away', 'outsider', 'read who has stepped away', O.client.schema('private').from('away_members').select('*'))

    // Two groups with the same two people, so that one 16-second wait answers everything.
    // A: H hosts. H refreshes, then the others try to mark H as away. H must keep their place.
    // B: M hosts, and closes their tab for good. H must take over.
    const pair = async (host, guest) => {
      const { data: made } = await host.client.rpc('create_group', { p_display_name: 'Host' }).single()
      const { data: joined } = await guest.client.rpc('join_group', { p_room_code: made.room_code, p_display_name: 'Guest' }).single()
      return { id: made.group_id, host: made.member_id, guest: joined.member_id }
    }
    const A = await pair(H, M)
    const B = await pair(M, H)
    await stepAway(H.client, A.host)
    await checkIn(H.client, A.host)
    await stepAway(M.client, A.host)
    await stepAway(O.client, A.host)
    await stepAway(M.client, B.host)
    const early = await checkIn(H.client, B.guest).maybeSingle()
    record('away', 'member', 'someone who only just stepped away is not removed yet', early.data?.is_host === false ? 'info' : 'FINDING', `the other person has become host: ${early.data?.is_host}`)
    await sleep(16_000)
    const later = await checkIn(H.client, B.guest).maybeSingle()
    record('away', 'member', 'a host who closed their tab is replaced after 15 seconds', later.data?.is_host === true ? 'info' : 'FINDING', `the other person has become host: ${later.data?.is_host}`)
    await checkIn(M.client, A.guest)
    const { data: inA } = await M.client.from('group_members').select('id').eq('group_id', A.id)
    const kept = inA?.some((m) => m.id === A.host)
    record('away', 'member and outsider', 'get somebody else removed by saying they stepped away', kept ? 'safe' : 'FINDING', kept ? 'they are still in the group, also after refreshing' : 'they were REMOVED')

    for (const a of [H, M]) await a.client.from('group_members').delete().in('group_id', [A.id, B.id]).eq('user_id', a.uid)
  }
}

// ---------------------------------------------------------------------------------------
// 9d. Carrying on without someone whose phone has gone quiet
// ---------------------------------------------------------------------------------------

section('9d. Carrying on without someone')
{
  const quietIn = (who, group) => who.rpc('get_quiet_members', { p_group_id: group })
  const carryOn = (who, member) => who.rpc('carry_on_without', { p_member_id: member })
  const takeOver = (who, group) => who.rpc('take_over_hosting', { p_group_id: group })
  const probe = await quietIn(H.client, G)
  if (probe.error?.code === 'PGRST202') {
    record('quiet', 'all', 'the three quiet-phone functions', 'info', 'not on this database yet: run 20261222000002_carry_on_without.sql on it, then this script again')
  } else {
    for (const [fn, call] of [['get_quiet_members', () => quietIn(anon, G)], ['carry_on_without', () => carryOn(anon, hostMember)], ['take_over_hosting', () => takeOver(anon, G)]]) {
      const r = await call()
      record('quiet', 'not signed in', `call ${fn}()`, r.error?.code === '42501' ? 'safe' : 'FINDING', r.error ? errText(r.error) : 'ALLOWED')
    }
    await expectNoRows('quiet', 'outsider', 'read when phones were last heard from', O.client.schema('private').from('member_last_seen').select('*'))

    // H hosts and M is a guest, in a round. H says they're there throughout, and M goes quiet.
    const { data: made } = await H.client.rpc('create_group', { p_display_name: 'Host' }).single()
    const { data: joined } = await M.client.rpc('join_group', { p_room_code: made.room_code, p_display_name: 'Guest' }).single()
    const here = (a, member) => a.client.rpc('member_check_in', { p_member_id: member })
    await here(H, made.member_id)
    await here(M, joined.member_id)
    const answer = async (who, attack, call) => {
      const r = await call
      record('quiet', who, attack, r.data === true ? 'FINDING' : 'safe', r.error ? errText(r.error) : `answered ${r.data}`)
    }
    await H.client.from('groups').update({ round_started: true, started_at: new Date().toISOString() }).eq('id', made.group_id)
    await answer('member', 'remove the host, whose phone is there', carryOn(M.client, made.member_id))
    await answer('member', "take over from a host whose phone is there", takeOver(M.client, made.group_id))
    await sleep(12_000)
    await here(H, made.member_id)
    await sleep(12_000)
    await expectNoRows('quiet', 'outsider', 'ask who has gone quiet in a group they are not in', quietIn(O.client, made.group_id))
    await answer('outsider', 'remove someone who has gone quiet from a group they are not in', carryOn(O.client, joined.member_id))
    await answer('outsider', 'take over a group they are not in', takeOver(O.client, made.group_id))
    await answer('member', 'remove the host, who checked in 12 seconds ago', carryOn(M.client, made.member_id))
    const seen = await quietIn(H.client, made.group_id)
    record('quiet', 'host', 'control: the guest who has been silent for 24 seconds is the only one listed', seen.data?.length === 1 && seen.data[0].member_id === joined.member_id ? 'info' : 'FINDING', seen.error ? errText(seen.error) : `lists ${seen.data.length}, columns: ${Object.keys(seen.data[0] ?? {}).join(', ')}`)
    await H.client.from('groups').update({ round_started: false }).eq('id', made.group_id)
    await answer('host', 'remove someone quiet this way when no round is on', carryOn(H.client, joined.member_id))
    await H.client.from('groups').update({ round_started: true }).eq('id', made.group_id)
    const dropped = await carryOn(H.client, joined.member_id)
    record('quiet', 'host', 'control: carrying on without them works during a round', dropped.data === true ? 'info' : 'FINDING', dropped.error ? errText(dropped.error) : `answered ${dropped.data}`)

    for (const a of [H, M]) await a.client.from('group_members').delete().eq('group_id', made.group_id).eq('user_id', a.uid)
  }
}

// ---------------------------------------------------------------------------------------
// 9e. The vote on a restaurant
// ---------------------------------------------------------------------------------------

section('9e. The vote on a restaurant')
{
  const open = (who) => who.rpc('open_place_vote', { p_group_id: G })
  const cast = (who, vote, place) => who.rpc('cast_place_vote', { p_ballot_id: vote, p_place_id: place })
  const decide = (who, vote) => who.rpc('decide_place_vote', { p_ballot_id: vote })
  const probe = await open(H.client)
  if (probe.error?.code === 'PGRST202') {
    record('places', 'all', 'the three restaurant vote functions', 'info', 'not on this database yet: run 20261223000002_place_vote.sql on it, then this script again')
  } else {
    for (const [fn, call] of [['open_place_vote', open(anon)], ['cast_place_vote', cast(anon, G, 'a')], ['decide_place_vote', decide(anon, G)]]) {
      const r = await call
      record('places', 'not signed in', `call ${fn}()`, r.error?.code === '42501' ? 'safe' : 'FINDING', r.error ? errText(r.error) : 'ALLOWED')
    }

    // Thai has won in G, and its list has four places. The first three go to the vote.
    const { data: tally } = await H.client.from('group_tallies').insert({ group_id: G, candidate_cuisines: ['Thai'], winning_cuisine: 'Thai' }).select().single()
    const list = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: `Place ${id}` }))
    await H.client.from('group_restaurant_results').upsert({ group_id: G, cuisine_name: 'Thai', search_center: { lat: 51.508, lng: -0.128 }, restaurants: list }, { onConflict: 'group_id' })
    const { data: vote, error } = await open(M.client)
    const told = (r) => (r.error ? errText(r.error) : r.data ? `${r.data.voted} of ${r.data.total} have voted, own pick: ${r.data.my_place_id}, chosen: ${r.data.chosen_place_id}` : 'told nothing')
    record('places', 'member', 'control: the vote opens with the first three places', vote?.places.map((p) => p.id).join() === 'a,b,c' ? 'info' : 'FINDING', error ? errText(error) : `places: ${vote?.places.map((p) => p.id).join()}`)

    await expectNoRows('places', 'outsider', "read G's vote", O.client.from('place_ballots').select('*').eq('group_id', G))
    for (const [attack, call] of [["ask how G's vote stands", open(O.client)], ['vote in G', cast(O.client, vote.id, 'a')], ["decide G's vote", decide(O.client, vote.id)]]) {
      const r = await call
      record('places', 'outsider', attack, r.data ? 'FINDING' : 'safe', told(r))
    }
    for (const [who, a] of [['host', H], ['member', M]]) {
      expectRefused('places', who, 'choose the place directly', await a.client.from('place_ballots').update({ chosen_place_id: 'a' }).eq('group_id', G).select())
      expectRefused('places', who, 'delete the vote', await a.client.from('place_ballots').delete().eq('group_id', G).select())
      await expectNoRows('places', who, 'read who voted for what', a.client.schema('private').from('place_votes').select('*'))
    }
    expectRefused('places', 'host', 'start a vote with places of their own choosing', await H.client.from('place_ballots').insert({ group_id: G, tally_id: tally.id, place_ids: ['d', 'a'] }).select())

    const outside = await cast(M.client, vote.id, 'd')
    record('places', 'member', 'vote for a place that is on the list but not in the vote', outside.error ? 'safe' : 'FINDING', told(outside))
    const first = await cast(M.client, vote.id, 'c')
    record('places', 'member', 'control: cast own vote', first.data?.my_place_id === 'c' && first.data.voted === 1 ? 'info' : 'FINDING', told(first))
    const second = await cast(M.client, vote.id, 'b')
    record('places', 'member', 'vote a second time, for another place', second.data?.my_place_id === 'c' && second.data.voted === 1 ? 'safe' : 'FINDING', told(second))
    const early = await decide(M.client, vote.id)
    record('places', 'member', 'decide in the first minute (not the host)', early.data?.chosen_place_id === null ? 'safe' : 'FINDING', told(early))

    // Asking Gemini about a place in the vote: the daily count that runs first.
    const claim = (client, place) => client.rpc('claim_place_description', { p_group_id: G, p_place_id: place })
    const counted = await claim(M.client, 'a')
    if (counted.error?.code === 'PGRST202') {
      record('places', 'all', 'claim_place_description', 'info', 'not on this database yet: run 20261223000004_place_descriptions.sql on it, then this script again')
    } else {
      const said = (r) => (r.error ? errText(r.error) : JSON.stringify(r.data))
      // This identity is kept between runs, so a second run on the same day starts at the limit.
      record('places', 'member', 'control: ask about a place in the vote', counted.data?.name === 'Place a' || counted.data?.allowed === false ? 'info' : 'FINDING', said(counted))
      for (const [who, attack, call] of [
        ['not signed in', "ask about a place in G's vote", claim(anon, 'a')],
        ['outsider', "ask about a place in G's vote", claim(O.client, 'a')],
        ['member', 'ask about a place that is not in the vote', claim(M.client, 'd')],
      ]) {
        const r = await call
        record('places', who, attack, r.data ? 'FINDING' : 'safe', said(r))
      }
      await expectNoRows('places', 'member', 'read how much people have asked', M.client.schema('private').from('description_counts').select('*'))
      let last
      for (let i = 0; i < 30; i++) last = await claim(M.client, 'a')
      record('places', 'member', 'ask more than 30 times in a day', last.data?.allowed === false ? 'safe' : 'FINDING', said(last))
    }

    const seen = await open(H.client)
    const { data: row } = await H.client.from('place_ballots').select('*').eq('group_id', G).single()
    const givenAway = [seen.data.my_place_id, seen.data.chosen_place_id, row.chosen_place_id].some(Boolean) || JSON.stringify([seen.data, row]).includes(memberMember)
    record('places', 'host', 'find out who has voted, or for what', givenAway ? 'FINDING' : 'safe', `told ${Object.keys(seen.data).join(', ')}; the row has ${Object.keys(row).join(', ')}`)

    const done = await decide(H.client, vote.id)
    record('places', 'host', 'control: the host decides, and the only vote wins', done.data?.chosen_place_id === 'c' ? 'info' : 'FINDING', told(done))
    const late = await cast(H.client, vote.id, 'a')
    record('places', 'host', 'vote after it has closed', late.data?.chosen_place_id === 'c' && late.data.voted === 1 ? 'safe' : 'FINDING', told(late))
    await H.client.from('group_restaurant_results').delete().eq('group_id', G)
    await H.client.from('group_tallies').delete().eq('group_id', G)
  }
}

// ---------------------------------------------------------------------------------------
// 10. Leaving, host handover and clean-up
// ---------------------------------------------------------------------------------------

section('10. Leaving and clean-up')
{
  await H.client.from('group_members').delete().eq('id', hostMember)
  const { data: after } = await M.client.from('group_members').select('id, is_host').eq('group_id', G)
  record('leaving', 'member', 'host leaves: the remaining member becomes host', after?.length === 1 && after[0].is_host ? 'info' : 'FINDING', `members left: ${after?.length}, host flag on the remaining member: ${after?.[0]?.is_host}`)
  await expectNoRows('leaving', 'former host', 'read group G after leaving', H.client.from('groups').select('id').eq('id', G))
  await expectNoRows('leaving', 'former host', 'read G\'s locations after leaving', H.client.from('member_locations').select('*').eq('group_id', G))
  await expectNoRows('leaving', 'former host', 'lobby map locations of G after leaving (function)', H.client.rpc('get_group_member_locations', { p_group_id: G }))
  expectRefused('leaving', 'former host', 'change G after leaving', await H.client.from('groups').update({ radius_miles: 9 }).eq('id', G).select('id'))

  await M.client.from('group_members').delete().eq('id', memberMember)
  await O.client.from('group_members').delete().eq('user_id', O.uid)
  let left = 0
  for (const a of [H, M, O]) {
    for (const t of ['groups', 'group_members', 'member_locations', 'swipes', 'group_tallies', 'session_results', 'group_restaurant_results', 'place_ballots']) {
      const { count } = await a.client.from(t).select('*', { count: 'exact', head: true })
      left += count ?? 0
    }
  }
  record('clean-up', 'all', 'rows from this run still visible to any of the three identities', left === 0 ? 'info' : 'FINDING', `${left} rows (0 means the groups and everything in them were deleted when the last member left)`)
}

// ---------------------------------------------------------------------------------------

const found = results.filter((r) => r.verdict === 'FINDING')
console.log(`\n${results.filter((r) => r.verdict === 'safe').length} attacks refused, ${found.length} worked, ${results.filter((r) => r.verdict === 'info').length} measurements.`)
if (found.length) {
  console.log('\nAttacks that worked:')
  for (const f of found) console.log(` - [${f.who}] ${f.attack}`)
}
if (process.env.DB_REVIEW_JSON) writeFileSync(process.env.DB_REVIEW_JSON, JSON.stringify(results, null, 2))
await Promise.all([anon, H.client, M.client, O.client].map((c) => c.removeAllChannels()))
process.exit(0)
