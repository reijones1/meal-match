import londonCurry from '../home-hero.jpg'

function HomeScreen({ onCreateGroup, onJoinGroup, onPlaySolo, onHowItWorks }) {
  return (
    <div className="screen home-screen">
      <h1>Can't decide where to eat? Let the group vote.</h1>
      <p className="subline">
        Everyone swipes on cuisines. Meal Match picks the place that's fairest on everyone's journey.
      </p>

      <div className="home-hero">
        {/* A katsu curry that is also a little London. Its floor shadow is part of the picture. */}
        <img src={londonCurry} alt="" width="900" height="900" draggable={false} />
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
    </div>
  )
}

export default HomeScreen
