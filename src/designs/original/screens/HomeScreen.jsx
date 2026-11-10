function HomeScreen({ onCreateGroup, onJoinGroup, onPlaySolo, onHowItWorks }) {
  return (
    <div className="home-screen">
      <h1 className="app-title">Meal Match</h1>
      <p className="home-subtitle">Decide what to eat, together.</p>

      <div className="home-actions">
        <button type="button" className="btn btn-primary" onClick={onCreateGroup}>
          Create a group
        </button>
        <button type="button" className="btn" onClick={onJoinGroup}>
          Join a group
        </button>
        <button type="button" className="btn" onClick={onPlaySolo}>
          Play solo
        </button>
      </div>

      <button type="button" className="btn-link home-help-link" onClick={onHowItWorks}>
        How it works
      </button>
    </div>
  )
}

export default HomeScreen
