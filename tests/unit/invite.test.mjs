// Invite links: making one, reading it back, and handing it over. No database.
// Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { clearInviteFromAddress, inviteLink, readInviteCode, sendInvite } from '../../src/lib/invite.js'

const SITE = { origin: 'https://meal-match-reijones1.vercel.app', pathname: '/' }
const LINK = inviteLink('KX7M2P', SITE)

describe('the link', () => {
  test('carries the code after the #, the part browsers never send to a website', () => {
    assert.equal(LINK, 'https://meal-match-reijones1.vercel.app/#join=KX7M2P')
    const { hash, search } = new URL(LINK)
    assert.equal(search, '')
    assert.equal(readInviteCode({ hash }), 'KX7M2P')
  })

  test('still works in lower case, or with punctuation a chat app left on the end', () => {
    for (const hash of ['#join=kx7m2p', '#join=KX7M2P.', '#join=KX7M2P)', '#join=KX7M2P&utm=chat']) {
      assert.equal(readInviteCode({ hash }), 'KX7M2P', hash)
    }
  })

  test("anything that isn't a join code is ignored", () => {
    for (const hash of ['', '#', '#join=', '#join=KX7M2PQ', '#join=<b>hi</b>', '#KX7M2P', '#rejoin=KX7M2P', '#access_token=abc']) {
      assert.equal(readInviteCode({ hash }), null, hash)
    }
  })

  test('comes out of the address afterwards, and the rest of the address stays', () => {
    const visited = []
    const history = { state: null, replaceState: (_state, _title, url) => visited.push(url) }
    clearInviteFromAddress({ location: { hash: '#join=KX7M2P', pathname: '/', search: '?design=2' }, history })
    clearInviteFromAddress({ location: { hash: '#something-else', pathname: '/', search: '' }, history })
    clearInviteFromAddress({ location: { hash: '', pathname: '/', search: '' }, history })
    assert.deepEqual(visited, ['/?design=2'])
  })
})

describe('tapping "Invite friends"', () => {
  // A pretend browser that notes down what it was asked to share or copy.
  function browser({ share, copy, touch = true }) {
    const sent = { shared: [], copied: [] }
    const note = (list, answer) => async (what) => {
      list.push(what)
      if (answer instanceof Error) throw answer
    }
    return {
      sent,
      matchMedia: () => ({ matches: touch }),
      navigator: {
        ...(share !== undefined && { share: note(sent.shared, share) }),
        ...(copy !== undefined && { clipboard: { writeText: note(sent.copied, copy) } }),
      },
    }
  }
  const closed = Object.assign(new Error('closed'), { name: 'AbortError' })
  const refused = Object.assign(new Error('refused'), { name: 'NotAllowedError' })

  test('opens the share menu on a phone, with the link kept separate from the message', async () => {
    const phone = browser({ share: 'ok', copy: 'ok' })
    assert.equal(await sendInvite(LINK, phone), 'shared')
    assert.equal(phone.sent.shared[0].url, LINK)
    assert.ok(!phone.sent.shared[0].text.includes('http'), 'or some chats would show the link twice')
    assert.equal(phone.sent.copied.length, 0)
  })

  test('closing the share menu does nothing, and leaves the clipboard alone', async () => {
    const phone = browser({ share: closed, copy: 'ok' })
    assert.equal(await sendInvite(LINK, phone), 'shared')
    assert.equal(phone.sent.copied.length, 0)
  })

  test("copies the link if the share menu won't open", async () => {
    const phone = browser({ share: refused, copy: 'ok' })
    assert.equal(await sendInvite(LINK, phone), 'copied')
    assert.deepEqual(phone.sent.copied, [LINK])
  })

  test('copies the link on a computer, even one with a share menu', async () => {
    const computer = browser({ share: 'ok', copy: 'ok', touch: false })
    assert.equal(await sendInvite(LINK, computer), 'copied')
    assert.deepEqual(computer.sent, { shared: [], copied: [LINK] })
  })

  test("says so when the browser can't share or copy, so the link can be shown instead", async () => {
    assert.equal(await sendInvite(LINK, browser({ copy: refused })), 'failed')
    assert.equal(await sendInvite(LINK, browser({})), 'failed')
  })
})
