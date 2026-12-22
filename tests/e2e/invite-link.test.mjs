// Inviting friends by link: sending it, joining with it, and what happens when it no longer works.
// The phone's real share menu can't be opened here, so these check what the app hands to it.
// Run with:  E2E_DEV_DB=yes npm run test:e2e
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE_URL, createGroup, headline, launch, lobbyOf, newPerson, openAddress, refresh, requireDevDatabase, startSwiping, swipeAll, swipeStepOne } from './helpers.mjs'

const A = 'Thai'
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

const linkFor = (code) => `${BASE_URL}/#join=${code}`
const codeBox = (page) => page.getByLabel('Join code')
const inviteButton = (page) => page.getByRole('button', { name: 'Invite friends' })
const startButton = (page) => page.getByRole('button', { name: 'Start a group' })

async function typeName(page, name) {
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Your name').press('Enter')
}

describe('sending a link', () => {
  test('a friend who opens the link types their name and is in, and a refresh keeps them there', () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      opened.push(host)
      const code = await createGroup(host, 'Alex')
      await host.evaluate(() => {
        navigator.share = async (invite) => {
          window.sharedInvite = invite
        }
      })
      await inviteButton(host).click()
      const { url } = await host.evaluate(() => window.sharedInvite)
      assert.equal(url, linkFor(code))

      const sam = await newPerson(browser, { openAt: url })
      opened.push(sam)
      assert.equal(await codeBox(sam).inputValue(), code)
      await sam.getByText(/Your friends are deciding where to eat/).waitFor()
      await typeName(sam, 'Sam')
      for (const p of [host, sam]) await p.locator('.member-list li').nth(1).waitFor()

      assert.equal(new URL(sam.url()).hash, '', 'the link has done its job')
      await refresh(sam)
      for (const p of [host, sam]) await p.locator('.member-list li').nth(1).waitFor()
      // Guests can invite people too.
      assert.equal(await inviteButton(sam).count(), 1)
    }))

  test('without a share menu the link is copied, and shown if it cannot be copied', () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      opened.push(host)
      const code = await createGroup(host, 'Alex')
      await host.evaluate(() => {
        navigator.share = undefined
        const writeText = async (text) => {
          window.copied = text
        }
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
      })
      await inviteButton(host).click()
      await host.getByText('Link copied. Paste it into your group chat.').waitFor()
      assert.equal(await host.evaluate(() => window.copied), linkFor(code))

      await host.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }))
      await inviteButton(host).click()
      await host.getByText(linkFor(code)).waitFor()
    }))
})

describe('when the link no longer works', () => {
  test('a link to a group that has gone says so, and typing a wrong code still gets the usual message', () =>
    withPeople(async (opened) => {
      const host = await newPerson(browser)
      opened.push(host)
      const code = await createGroup(host, 'Alex')
      await host.locator('.member-list li').first().waitFor()
      await host.getByRole('button', { name: 'Leave group' }).click()
      await startButton(host).waitFor()

      const sam = await newPerson(browser, { openAt: linkFor(code) })
      opened.push(sam)
      await typeName(sam, 'Sam')
      await sam.getByText("This invite doesn't work any more. Ask your friends for a new one.").waitFor()

      await codeBox(sam).fill('ZZZZ')
      await codeBox(sam).press('Enter')
      await sam.getByText(/No group found with that code/).waitFor()
    }))

  test('a link opened during a round says to wait, and works once the host taps Play again', () =>
    withPeople(async (opened) => {
      const { host, guests, code } = await lobbyOf(browser, 'Alex', ['Sam'])
      const everyone = [host, ...guests]
      opened.push(...everyone)
      await startSwiping(host, everyone)

      const late = await newPerson(browser, { openAt: linkFor(code) })
      opened.push(late)
      await typeName(late, 'Late')
      await late.getByText("They've already started a round. Try again once the host taps Play again.").waitFor()

      await swipeStepOne(everyone)
      await Promise.all(everyone.map((p) => swipeAll(p, [A])))
      for (const p of everyone) await headline(p, `${A} it is.`).waitFor(RESULT)
      const reopened = host.waitForResponse((r) => r.url().includes('/rest/v1/groups') && r.request().method() === 'PATCH')
      await host.getByRole('button', { name: 'Play again' }).click()
      assert.ok((await reopened).ok())

      await late.getByRole('button', { name: 'Join group' }).click()
      await late.locator('.member-list li').nth(2).waitFor()
    }))
})

describe('opening a link in a tab that is already using the app', () => {
  test('a link to the group they are in keeps their place; a link to another group opens Join', () =>
    withPeople(async (opened) => {
      const { host, guests, code } = await lobbyOf(browser, 'Alex', ['Sam'])
      const [sam] = guests
      const other = await newPerson(browser)
      opened.push(host, sam, other)
      const otherCode = await createGroup(other, 'Jordan')

      // Straight into the address bar: only the end of the address changes, so nothing reloads.
      await openAddress(sam, linkFor(code))
      await sam.waitForFunction(() => window.location.hash === '')
      assert.equal(await sam.locator('.member-list li').count(), 2)

      // From another website, in the same tab: the app starts again.
      await sam.goto('about:blank')
      await openAddress(sam, linkFor(code))
      await sam.locator('.member-list li').nth(1).waitFor()
      assert.equal(new URL(sam.url()).hash, '')

      await sam.goto('about:blank')
      await openAddress(sam, linkFor(otherCode))
      assert.equal(await codeBox(sam).inputValue(), otherCode)
      await typeName(sam, 'Sam')
      for (const p of [other, sam]) await p.locator('.member-list li').nth(1).waitFor()
      assert.equal((await sam.locator('.room-code-display').textContent()).trim(), otherCode)
    }))

  test('a link opened from the start page goes to Join, and Back forgets it', () =>
    withPeople(async (opened) => {
      const sam = await newPerson(browser)
      opened.push(sam)
      await startButton(sam).waitFor()
      await openAddress(sam, linkFor('KX7M2P'))
      await codeBox(sam).waitFor()
      assert.equal(await codeBox(sam).inputValue(), 'KX7M2P')

      await sam.getByRole('button', { name: 'Back' }).click()
      await startButton(sam).waitFor()
      await refresh(sam)
      await sam.getByRole('button', { name: 'Have a code? Join a group' }).click()
      assert.equal(await codeBox(sam).inputValue(), '')
    }))
})
