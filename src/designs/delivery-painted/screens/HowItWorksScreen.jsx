import { useEffect, useRef } from 'react'
import lobby from '../help/lobby.webp'
import moods from '../help/moods.webp'
import results from '../help/results.webp'
import shots from '../help/shots.json'

// The images, their sizes and highlight positions all come from
// scripts/capture-help-screenshots.mjs, so re-running it updates everything here.
const IMAGES = { lobby, moods, results }

// Highlights are CSS outlines placed over the image (in percent of its size) rather than baked
// into it, so they stay sharp at any size.
function Screenshot({ name, alt }) {
  const { width, height, marks } = shots[name]
  return (
    <figure className="help-shot">
      <img src={IMAGES[name]} alt={alt} width={width} height={height} loading="lazy" decoding="async" />
      {marks.map((m) => (
        <span
          key={`${m.x}-${m.y}`}
          className="help-shot-mark"
          style={{ left: `${m.x - m.w / 2}%`, top: `${m.y - m.h / 2}%`, width: `${m.w}%`, height: `${m.h}%` }}
          aria-hidden="true"
        />
      ))}
    </figure>
  )
}

// One picture per step: more made the page long without explaining more.
const STEPS = [
  {
    title: 'Get everyone in',
    text: 'Start a group and tap Invite friends to send the link, or read out the code. When everyone’s in, the host taps Start swiping.',
    shot: { name: 'lobby', alt: 'Lobby with the Invite friends button, a map and list of three people, and Start swiping' },
  },
  {
    title: 'Swipe',
    text: 'Right for yes, left to pass. Moods come first, then cuisines to match.',
    shot: { name: 'moods', alt: 'The Noodles & rice mood card with the Pass and Yes please buttons below it' },
  },
  {
    title: 'Pick a place',
    text: 'The most yeses wins, and a draw goes to a quick vote. Then you all vote on the three best places near everyone. (The ones shown here are made up.)',
    shot: { name: 'results', alt: 'Results screen saying Thai it is, with a map and a vote between nearby restaurants' },
  },
]

const THINGS_TO_KNOW = [
  'Only the host can change settings or start a round.',
  'If the host leaves, the next person to have joined becomes host.',
  'Invite links and join codes work for 24 hours, and not once a round has started.',
  "To let new people in after a round, the host taps Play again. That reopens the group.",
  'The app asks for your location to show the group on a map and find restaurants. The search starts from where the host is, and they can change that.',
  'Each browser counts as one person. To try it with several people, use different browsers or devices, not several private windows.',
]

function HowItWorksScreen({ onBack }) {
  const headingRef = useRef(null)

  // Opening the page moves focus to its heading, so keyboard and screen-reader users start here.
  useEffect(() => {
    window.scrollTo(0, 0)
    headingRef.current?.focus()
  }, [])

  return (
    <div className="help-screen">
      <h1 ref={headingRef} tabIndex={-1}>
        How Dishagree works
      </h1>
      <p className="help-intro">
        Dishagree helps a group decide what to eat. Everyone swipes yes or no on types of food, the app finds what
        most of you want, then shows good places nearby.
      </p>

      <h2>Step by step</h2>
      <ol className="help-steps">
        {STEPS.map((step) => (
          <li key={step.title}>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
            <div className="help-shots">
              <Screenshot {...step.shot} />
            </div>
          </li>
        ))}
      </ol>

      <h2>Playing solo</h2>
      <p>Tap Play solo to swipe on your own: moods first, then cuisines. Pick one of the best three places near you, get directions, or send it to a friend.</p>

      <h2>Things to know</h2>
      <ul className="help-notes">
        {THINGS_TO_KNOW.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>

      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onBack}>
          Got it
        </button>
      </div>
    </div>
  )
}

export default HowItWorksScreen
