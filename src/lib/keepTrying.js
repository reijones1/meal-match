// Runs `attempt` until it works, waiting a little longer after each failure. For saves that must not
// be lost to a moment of bad signal. No database code here, so it can be tested alone.
//
// `attempt(signal)` returns 'done' (it worked), 'stop' (no point trying again) or 'retry'. An error
// it throws counts as 'retry'. Each try is given up on after `timeoutMs`, because a request sent just
// as the signal drops can otherwise hang for minutes.
// Resolves true once it worked, or false if it was told to stop, used up its `tries` or was aborted.
const WAITS_MS = [500, 1000, 2000, 4000]

export async function keepTrying(attempt, { signal, tries = Infinity, waitsMs = WAITS_MS, timeoutMs = 8000 } = {}) {
  for (let tried = 1; !signal?.aborted; tried += 1) {
    const outcome = await oneTry(attempt, signal, timeoutMs)
    if (outcome === 'done') return true
    if (outcome === 'stop' || tried >= tries) return false
    await wait(waitsMs[Math.min(tried, waitsMs.length) - 1], signal)
  }
  return false
}

async function oneTry(attempt, signal, timeoutMs) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const gaveUp = new Promise((resolve) => controller.signal.addEventListener('abort', () => resolve('retry')))
  signal?.addEventListener('abort', abort)
  const timer = setTimeout(abort, timeoutMs)
  try {
    return await Promise.race([attempt(controller.signal), gaveUp])
  } catch {
    return 'retry'
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

// Resolves after `ms`, or straight away if the browser says the connection is back or `signal` aborts.
function wait(ms, signal) {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', finish)
      globalThis.removeEventListener?.('online', finish)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    signal?.addEventListener('abort', finish)
    globalThis.addEventListener?.('online', finish)
  })
}
