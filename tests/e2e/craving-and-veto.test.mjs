// "Craving" (a strong yes, worth 1.5 yeses, one per person) and "Not tonight" (a veto) on step 2's cuisine
// cards. They are off unless the host switches them on in the settings.
// Needs supabase/migrations/20261220000001_craving_and_veto.sql applied on dev.
// Run with:  E2E_DEV_DB=yes npm run test:e2e
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { headline, launch, lobbyOf, requireDevDatabase, startSwiping, swipeStepOne, swipeWith } from './helpers.mjs'

// Step 2 is the nine cuisines tagged Noodles & rice (see swipeStepOne), so these are always there.
const A = 'Thai'
const B = 'Japanese'
const RESULT = { timeout: 60_000 }

let browser
before(async () => {
  requireDevDatabase()
  browser = await launch()
})
after(async () => {
  await browser?.close()
})

async function withPeople(fn) {
  const opened = []
  try {
    await fn(opened)
  } finally {
    await Promise.all(opened.map((p) => p.context().close().catch(() => {})))
  }
}

async function switchExtrasOn(host) {
  await host.getByRole('button', { name: 'Session settings' }).click()
  await host.getByRole('group', { name: 'Craving and Not tonight' }).getByRole('button', { name: 'On' }).click()
  await host.getByRole('button', { name: 'Close' }).first().click()
}

// A group in step 2, with the extra buttons on.
async function playTo(opened, guestNames) {
  const { host, guests } = await lobbyOf(browser, 'Alex', guestNames)
  const everyone = [host, ...guests]
  opened.push(...everyone)
  await switchExtrasOn(host)
  await startSwiping(host, everyone)
  await swipeStepOne(everyone)
  return { host, guests, everyone }
}

describe('Craving and Not tonight', () => {
  test('switched on, the extra buttons are on the cuisine cards but not on the mood cards', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      opened.push(host, ...guests)
      await switchExtrasOn(host)
      await startSwiping(host, [host, ...guests])
      assert.equal(await host.getByRole('button', { name: 'Craving' }).count(), 0, 'step 1 is plain yes or no')
      await swipeStepOne([host, ...guests])
      await host.getByRole('button', { name: 'Craving' }).waitFor()
      await host.getByRole('button', { name: 'Not tonight' }).waitFor()
    }))

  test('the extra buttons are off unless the host switches them on', () =>
    withPeople(async (opened) => {
      const { host, guests } = await lobbyOf(browser, 'Alex', ['Sam'])
      opened.push(host, ...guests)
      await startSwiping(host, [host, ...guests])
      await swipeStepOne([host, ...guests])
      for (const p of [host, ...guests]) {
        assert.equal(await p.getByRole('button', { name: 'Craving' }).count(), 0)
        assert.equal(await p.getByRole('button', { name: 'Not tonight' }).count(), 0)
      }
    }))

  test('a Craving breaks what would be a draw', () =>
    withPeople(async (opened) => {
      const { everyone, host, guests } = await playTo(opened, ['Sam'])
      await Promise.all([swipeWith(host, { craving: [A] }), swipeWith(guests[0], { yes: [B] })])
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  test('Not tonight takes a cuisine out even when others like it', () =>
    withPeople(async (opened) => {
      const { everyone, host, guests } = await playTo(opened, ['Sam', 'Jordan'])
      // Thai: two yeses and a veto. Japanese: one yes. Without the veto Thai would win.
      await Promise.all([
        swipeWith(host, { yes: [A, B] }),
        swipeWith(guests[0], { yes: [A] }),
        swipeWith(guests[1], { notTonight: [A] }),
      ])
      for (const p of everyone) await headline(p, `${B} it is.`).waitFor(RESULT)
    }))

  test('if everything that got a yes is vetoed, the veto is softened and the cuisine with the fewest vetoes wins', () =>
    withPeople(async (opened) => {
      const { everyone, host, guests } = await playTo(opened, ['Sam', 'Jordan'])
      // Thai: yes, yes, veto. Japanese: yes, veto, veto. Both vetoed, so Thai (fewer vetoes) wins.
      await Promise.all([
        swipeWith(host, { yes: [A, B] }),
        swipeWith(guests[0], { yes: [A], notTonight: [B] }),
        swipeWith(guests[1], { notTonight: [A, B] }),
      ])
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
    }))

  test('the most-voted cuisine wins even without a majority, and the runner-up is listed', () =>
    withPeople(async (opened) => {
      const { everyone, host, guests } = await playTo(opened, ['Sam', 'Jordan', 'Kit'])
      // Thai 2 of 4, Japanese 1 of 4.
      await Promise.all([
        swipeWith(host, { yes: [A, B] }),
        swipeWith(guests[0], { yes: [A] }),
        swipeWith(guests[1], {}),
        swipeWith(guests[2], {}),
      ])
      for (const p of everyone) {
        await headline(p, `${A} it is.`).waitFor(RESULT)
        await p.getByText(new RegExp(`Also in the running: ${B}`)).waitFor(RESULT)
      }
    }))

  test('each person gets one Craving per round', () =>
    withPeople(async (opened) => {
      const { host } = await playTo(opened, ['Sam'])
      await host.getByRole('button', { name: 'Craving', exact: true }).click()
      await host.getByRole('button', { name: 'Craving used' }).waitFor()
      assert.equal(await host.getByRole('button', { name: 'Craving used' }).isDisabled(), true)
    }))
})
