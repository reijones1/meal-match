import { useEffect, useRef } from 'react'
import home from '../help/home.webp'
import join from '../help/join.webp'
import lobby from '../help/lobby.webp'
import settings from '../help/settings.webp'
import swipe from '../help/swipe.webp'
import results from '../help/results.webp'
import restaurants from '../help/restaurants.webp'
import solo from '../help/solo.webp'
import shots from '../help/shots.json'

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
    text: "The lobby shows the join code, who's joined and a map of where everyone is, with the midpoint. Everyone in the group can see roughly where you are (about a kilometre; only the host sees closer). If someone's location is off, it says so by their name. The host can open settings with the gear icon, then taps Start swiping when everyone's in.",
    shots: [
      { name: 'lobby', alt: 'Lobby showing the join code, a map of the group with a midpoint, and three members, with the host marked' },
      { name: 'settings', alt: 'Settings with card type, deck size and appearance' },
    ],
  },
  {
    title: 'Swipe',
    text: "There are two steps. Step 1 is six moods, like Spicy & bold or Noodles & rice. The moods most of the group liked decide step 2, which is the cuisines to match. Swipe right or tap the tick for what you fancy. Swipe left or tap the cross to pass. The host can switch on two extras for step 2 in the settings: Craving, which counts as one and a half yeses (you get one each), and Not tonight, which rules a cuisine out for everyone (unless that would leave nothing). Everyone sees the same cards. Where we can tell, step 2 only has cuisines with good options open near the group.",
    shots: [{ name: 'swipe', alt: 'A card with the pass and yes buttons below it' }],
  },
  {
    title: 'See the winner and places to eat',
    text: "When everyone's finished, the cuisine with the most yeses wins. If it's a draw, everyone sees the tied cuisines side by side with real restaurants nearby and votes for one. If the votes tie too, the host picks. Then you'll see restaurants near the group on a map, with travel times for everyone.",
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
  'The app asks for your location to find restaurants near the group, and to check which cuisines have enough places open nearby. The host can search from one member’s location instead.',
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
        How Meal Match works
      </h1>
      <p className="help-intro">
        Meal Match helps a group decide what to eat. Everyone swipes yes or no on types of food, the app finds what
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
