// What people see when something fails. Browsers, Supabase and Google word their errors for developers
// ("TypeError: Failed to fetch"), so an error's own message only goes on screen if the app wrote it for
// people. No database or browser code here, so it can be tested alone.

// An error whose message is for the person using the app. Throw this one to have it shown as it is.
export class ErrorForPeople extends Error {}

// A request that got no answer, in the words of Chrome, Safari and Firefox, and of the Google loader in
// index.html.
const NO_ANSWER = /failed to fetch|load failed|network ?error|could not load/i

// `fallback` is the screen's own way of saying what didn't work. If the signal went, it ends by saying to
// check that first. The technical text goes to the console, for whoever has to find out why.
export function friendlyMessage(err, fallback, { navigator } = globalThis) {
  if (err instanceof ErrorForPeople) return err.message
  console.error(fallback, err)
  const noSignal = navigator?.onLine === false || NO_ANSWER.test(err?.message)
  return noSignal ? `${fallback.replace(/ Please try again\.$/, '')} Check your signal, then try again.` : fallback
}
