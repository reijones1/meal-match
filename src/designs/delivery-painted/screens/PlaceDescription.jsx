// What a place in the vote is like: three short lines from Gemini. Google's rules for them: word for word, with
// their Google Maps links straight after and at most one tap away, and "Google Maps" never changed, translated or
// split over two lines. Logic: core/hooks/usePlaceDescriptions.
//
// The space is kept from the start, so the vote buttons don't move under someone's thumb when the words arrive.
function PlaceDescription({ description }) {
  if (!description || description.status === 'limit') return null
  const { status, text, sources } = description
  return (
    <div className="place-description" aria-busy={status === 'loading'}>
      {status === 'ready' ? (
        <>
          <p className="place-description-text">{text}</p>
          <details className="place-description-note">
            <summary>
              From{' '}
              <span className="google-maps" translate="no">
                Google Maps
              </span>
            </summary>
            <ul translate="no">
              {sources.map(({ name, url }) => (
                <li key={url}>
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    {name}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p className="place-description-note">{status === 'loading' ? 'Reading the reviews…' : 'No description for this one.'}</p>
      )}
    </div>
  )
}

export default PlaceDescription
