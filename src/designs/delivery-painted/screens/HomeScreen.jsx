import londonCurry from '../home-hero.jpg'
import DishStrip from './DishStrip'
import ScreenHeading from './ScreenHeading'

// The argument around the bowl, in the order it pops up. The last line is Dishagree settling it,
// worded like the real results screen; the bowl is a katsu curry, so Japanese wins.
const CHAT = [
  { text: 'Pizza?', place: 'top-left' },
  { text: 'We had pizza yesterday', place: 'top-right' },
  { text: "I'm easy", place: 'bottom-left' },
  { text: 'Japanese it is.', place: 'verdict' },
]

const STEPS = [
  { title: 'Get everyone in', text: 'Send a link or read out the code. Nothing to download.' },
  { title: 'Swipe on food', text: 'Everyone gets the same cards. “I don’t mind” is not one of them.' },
  { title: 'Go and eat', text: 'The favourite wins, and you get places to eat nearby.' },
]

function HomeScreen({ onCreateGroup, onJoinGroup, onPlaySolo, onHowItWorks }) {
  return (
    <div className="screen home-screen">
      <ScreenHeading>
        Agree to disagree? <span className="home-pun">Use Dishagree.</span>
      </ScreenHeading>
      <p className="subline">Can't decide where to eat? Swipe, and the favourite wins.</p>

      <div className="home-hero">
        {/* A katsu curry that is also a little London. Its floor shadow is part of the picture. */}
        <img src={londonCurry} alt="" width="900" height="900" draggable={false} />
        <ul className="home-chat" aria-label="A group deciding what to eat">
          {CHAT.map(({ text, place }, i) => (
            <li key={place} className={`home-bubble home-bubble-${place}`} style={{ '--i': i }}>
              {text}
            </li>
          ))}
        </ul>
      </div>

      <div className="bottom-bar">
        <button type="button" className="btn btn-primary" onClick={onCreateGroup}>
          Start a group
        </button>
        <button type="button" className="btn-text" onClick={onJoinGroup}>
          Have a code? Join a group
        </button>
        <div className="text-actions">
          <button type="button" className="btn-text" onClick={onPlaySolo}>
            Play solo
          </button>
          <button type="button" className="btn-text" onClick={onHowItWorks}>
            How it works
          </button>
        </div>
      </div>

      <DishStrip />

      <section className="home-steps">
        <h2>From “dunno, you pick” to dinner</h2>
        <ol>
          {STEPS.map(({ title, text }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

export default HomeScreen
