import { useEffect, useRef } from 'react'
import home from '../assets/help/home.webp'
import join from '../assets/help/join.webp'
import lobby from '../assets/help/lobby.webp'
import settings from '../assets/help/settings.webp'
import swipe from '../assets/help/swipe.webp'
import results from '../assets/help/results.webp'
import restaurants from '../assets/help/restaurants.webp'
import solo from '../assets/help/solo.webp'
import shots from '../assets/help/shots.json'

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
    text: 'One person taps Create a group and gets a five-character room code. Everyone else taps Join a group and types their name and that code.',
    shots: [
      { name: 'home', alt: 'Start page with Create a group, Join a group and Play solo buttons' },
      { name: 'join', alt: 'Join screen with a name and room code filled in' },
    ],
  },
  {
    title: 'Wait in the lobby',
    text: "The lobby shows the room code and who's joined. The host can open settings with the gear icon, then taps Start swiping when everyone's in.",
    shots: [
      { name: 'lobby', alt: 'Lobby showing the room code and three members, with the host marked' },
      { name: 'settings', alt: 'Session settings with card type and deck size' },
    ],
  },
  {
    title: 'Swipe',
    text: 'Swipe right or tap Yes on food you fancy, swipe left or tap No on food you don’t. Everyone sees the same cards.',
    shots: [{ name: 'swipe', alt: 'A cuisine card with No and Yes buttons below it' }],
  },
  {
    title: 'See the winner and places to eat',
    text: "When everyone's finished, the most popular choice wins. If there's no clear winner, the host picks from the top choices. You'll then see nearby restaurants on a map, with travel times for the group.",
    shots: [
      { name: 'results', alt: 'Results screen showing the winning cuisine' },
      { name: 'restaurants', alt: 'Map and list of nearby restaurants for the winning cuisine' },
    ],
  },
]

const THINGS_TO_KNOW = [
  'Only the host can change settings or start a round.',
  'If the host leaves, the next person to have joined becomes host.',
  'Room codes work for 24 hours, and not once a round has started.',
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
      <button type="button" className="btn btn-restart help-back" onClick={onBack}>
        Back to home
      </button>

      <h1 className="app-title" ref={headingRef} tabIndex={-1}>
        How it works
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

      <button type="button" className="btn btn-primary" onClick={onBack}>
        Got it
      </button>
    </div>
  )
}

export default HowItWorksScreen
