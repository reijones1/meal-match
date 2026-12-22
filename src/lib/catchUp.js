// Live updates can be missed: a phone that was locked, a signal that dropped, a connection that had
// to start again. A missed "the round has started" would leave someone waiting for good, so each group
// screen can also read where things stand from the database. This decides when that read runs. No
// database or browser code here, so it can be tested alone.
//
//  - Asked several times at once (several channels connecting, say), it reads once.
//  - One read at a time, so a slow connection doesn't pile requests up. If asked during a read, it
//    reads once more afterwards, because the first may have been too early to see what changed.
//  - A read that fails is only logged: the next one covers it.
export function createCatchUp(read, { settleMs = 150, stuckMs = 15000 } = {}) {
  let timer = null
  let current = null // the read under way, as { startedAt }
  let again = false

  const isBusy = () => current !== null && Date.now() - current.startedAt < stuckMs

  async function run() {
    timer = null
    if (isBusy()) {
      again = true
      return
    }
    const mine = { startedAt: Date.now() }
    current = mine
    try {
      await read()
    } catch (err) {
      console.warn('Could not catch up with the group, will try again:', err?.message ?? err)
    }
    if (current !== mine) return // it was stuck, and another read has taken over
    current = null
    if (again) {
      again = false
      ask()
    }
  }

  function ask() {
    clearTimeout(timer)
    timer = setTimeout(run, settleMs)
  }

  return {
    ask,
    // For a steady timer: skipped if a read is already waiting or under way.
    tick() {
      if (timer === null && !isBusy()) ask()
    },
    cancel() {
      clearTimeout(timer)
      timer = null
      again = false
    },
  }
}

// For setState: keeps what is already there if the new data says the same, so reading it again
// doesn't redraw the screen or set off anything that watches it (some of which costs a Google search).
// Fields are compared by name, because live updates and database reads can list them in a different order.
export const unlessSame = (next) => (prev) => (asText(prev) === asText(next) ? prev : next)

const asText = (data) =>
  JSON.stringify(data, (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort()) : value,
  )
