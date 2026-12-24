// The app's only server code. Asks Gemini, which reads Google Maps reviews, what a restaurant is like. It runs on
// Supabase so that the Gemini key never reaches a browser.
//
// To put it on a project (dev first): Supabase > Edge Functions > Deploy a new function > Via Editor, name it
// describe-place, paste this whole file, Deploy. Leave "Verify JWT" on. It needs, on the same project:
//   - the secret GEMINI_API_KEY
//   - supabase/migrations/20261223000004_place_descriptions.sql, which checks who is asking and counts questions
// The website keeps no old versions, so this file is the real copy: change it here, then paste it again.
//
// Google's rules (https://aistudio.google.com/docs/maps-grounding, and the Gemini API terms): the answer is shown
// word for word, followed by its Google Maps links, and only to the person who asked. So nothing here saves it,
// and it must never be saved with the group's results.
//
// Body: { groupId, placeId }. Answers { text, sources: [{ name, url }] }, or { unavailable: 'limit' | 'none' }.

const MODEL = 'gemini-helium' // the secret GEMINI_MODEL, if there is one, is used instead
const THINKING = 'minimal' // most of the price of an answer. The secret GEMINI_THINKING (low, medium, high) is used instead
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions'
const TIMEOUT_MS = 25_000 // for both tries together

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const reply = (body, status = 200) => Response.json(body, { status, headers: CORS })

// The name and address come from the group's saved list, so they're kept to one short line each.
const oneLine = (value, limit) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, limit)

export function questionAbout({ name, address }) {
  return `Restaurant: ${oneLine(name, 120)}
Address: ${oneLine(address, 200)}

Using Google Maps reviews of this exact branch, answer in three short lines of plain text:
1. what kind of restaurant it is
2. two or three popular dishes, by name, not just one
3. the mood
Use no more than 7 words per line, in British English. Don't number or label the lines, and don't add anything before or after them. Be specific to this place, and avoid words like "delicious" and "authentic". Every line must say something true and useful. If the reviews don't name any dishes, use line 2 for the kind of food the place is known for. Never invent a dish, and never say that something is unclear, unknown or not mentioned.`
}

// What Gemini wrote in the end, with the Google Maps pages it used. Null if it used none: then there is nothing to
// link to, and no reason to believe it.
export function readAnswer(interaction) {
  const outputs = (interaction?.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .map((step) => (step.content ?? []).filter((block) => block.type === 'text' && block.text))
    .filter((blocks) => blocks.length > 0)
  const blocks = outputs.at(-1) ?? []
  const text = blocks.map((block) => block.text).join('')
  const sources = new Map()
  for (const { type, name, url } of blocks.flatMap((block) => block.annotations ?? [])) {
    if (type === 'place_citation' && name && url?.startsWith('https://')) sources.set(url, { name, url })
  }
  return text.trim() && sources.size > 0 ? { text, sources: [...sources.values()] } : null
}

// It's told never to say this. An answer can't be edited (Google's rules), so one that does is asked for again.
const SHRUG = /\b(not (clear|mentioned|specified|available|known|stated)|unclear|unknown|no (information|reviews|details))\b/i

// Asked as the person whose phone it is, so the database's own rules decide.
async function claim(request, { groupId, placeId }) {
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/claim_place_description`, {
    method: 'POST',
    headers: {
      apikey: request.headers.get('apikey') ?? '',
      Authorization: request.headers.get('Authorization') ?? '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_group_id: groupId, p_place_id: placeId }),
  })
  if (!response.ok) throw new Error(`The database answered ${response.status}: ${await response.text()}`)
  return response.json()
}

async function askGemini(place, signal) {
  const { lat, lng } = place.location ?? {}
  const near = Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : {}
  const response = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: {
      'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '',
      'Content-Type': 'application/json',
      'Api-Revision': '2026-05-20',
    },
    body: JSON.stringify({
      model: Deno.env.get('GEMINI_MODEL') || MODEL,
      input: questionAbout(place),
      tools: [{ type: 'google_maps', ...near }],
      generation_config: { thinking_level: Deno.env.get('GEMINI_THINKING') || THINKING },
      store: false, // or Google keeps a copy for 55 days
    }),
    signal,
  })
  if (!response.ok) throw new Error(`Gemini answered ${response.status}: ${(await response.text()).slice(0, 500)}`)
  const interaction = await response.json()
  console.log('Used:', JSON.stringify(interaction.usage ?? null)) // what it cost, in the function's Logs
  return interaction
}

export async function handle(request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (request.method !== 'POST') return reply({ error: 'POST only' }, 405)
  try {
    const { groupId, placeId } = await request.json().catch(() => ({}))
    if (typeof groupId !== 'string' || typeof placeId !== 'string') return reply({ error: 'groupId and placeId are needed' }, 400)

    const place = await claim(request, { groupId, placeId })
    if (!place) return reply({ error: "Not a place in your group's vote" }, 403)
    if (!place.allowed) return reply({ unavailable: 'limit' })

    const signal = AbortSignal.timeout(TIMEOUT_MS)
    for (let tries = 0; tries < 2; tries++) {
      // Asking again costs money too, so it counts as another question, and isn't done if that's over the limit.
      if (tries > 0 && !(await claim(request, { groupId, placeId }))?.allowed) break
      const answer = readAnswer(await askGemini(place, signal))
      if (answer && !SHRUG.test(answer.text)) return reply(answer)
    }
    return reply({ unavailable: 'none' })
  } catch (error) {
    console.error('Could not describe a place:', error) // in Supabase > Edge Functions > describe-place > Logs
    return reply({ error: 'Something went wrong' }, 502)
  }
}

export default { fetch: handle }
