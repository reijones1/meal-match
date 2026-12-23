import { useEffect, useRef } from 'react'
import home from '../../meal-match/help/home.webp'
import join from '../../meal-match/help/join.webp'
import lobby from '../../meal-match/help/lobby.webp'
import settings from '../../meal-match/help/settings.webp'
import swipe from '../../meal-match/help/swipe.webp'
import results from '../../meal-match/help/results.webp'
import restaurants from '../../meal-match/help/restaurants.webp'
import solo from '../../meal-match/help/solo.webp'
import shots from '../../meal-match/help/shots.json'

// The images, their sizes and highlight positions all come from
// scripts/capture-help-screenshots.mjs, so re-running it updates everything here.
const IMAGES = { home, join, lobby, settings, swipe, results, restaurants, solo }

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

const STEPS = [
  {
    title: 'Create or join a group',
    text: "One person taps Start a group, then Invite friends to send everyone a link. They open it, type their name and they're in. Or read out the six-character join code: friends tap “Have a code? Join a group” and type it in.",
    shots: [
      { name: 'home', alt: 'Start page with Start a group and Have a code? Join a group' },
      { name: 'join', alt: 'Join screen with a name and join code filled in' },
    ],
  },
  {
    title: 'Wait in the lobby',
    text: "The lobby shows the join code and who's joined. The host can open settings with the gear icon, then taps Start swiping when everyone's in.",
    shots: [
      { name: 'lobby', alt: 'Lobby showing the join code and three members, with the host marked' },
      { name: 'settings', alt: 'Settings with card type, deck size and appearance' },
    ],
  },
  {
    title: 'Swipe',
    text: 'Swipe right or tap the tick for food you fancy. Swipe left or tap the cross to pass. Everyone sees the same cards.',
    shots: [{ name: 'swipe', alt: 'A cuisine card with the pass and yes buttons below it' }],
  },
  {
    title: 'See the winner and pick a place',
    text: "When everyone's finished, the food with the most yeses wins. If it's a draw, you vote between the ones that tied. Then the three best places near the group go to a vote, and everyone sees the one that wins, with directions.",
    shots: [
      { name: 'results', alt: 'Results screen showing the winning cuisine' },
      { name: 'restaurants', alt: 'Map and list of nearby restaurants for the winning cuisine' },
    ],
  },
]

const THINGS_TO_KNOW = [
  'Only the host can change settings or start a round.',
  'If the host leaves, the next person to have joined becomes host.',
  'Invite links and join codes work for 24 hours, and not once a round has started.',
  "To let new people in after a round, the host taps Play again. That reopens the group.",
  'The app asks for your location to find restaurants near the group. The host can search from one member’s location instead.',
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
              {step.shots.map((shot) => (
                <Screenshot key={shot.alt} {...shot} />
              ))}
            </div>
          </li>
        ))}
      </ol>

      <h2>Playing solo</h2>
      <p>Tap Play solo to swipe on your own. At the end you'll see your favourite and restaurants near you.</p>
      <div className="help-shots">
        <Screenshot name="solo" alt="Solo start screen with the settings button and Start swiping" />
      </div>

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
