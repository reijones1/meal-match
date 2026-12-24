import RisoImage from './RisoImage'
import { foodFor } from './moodPictures'

// Something to look at, and talk about, while the others finish: the food this person said yes to. Only
// their own votes, on their own phone.
function YourYeses({ items }) {
  if (items.length === 0) {
    return <p className="your-yeses-none">You passed on everything. Let's hope the others are hungrier.</p>
  }
  return (
    <section className="your-yeses" aria-label="What you said yes to">
      <h2>You said yes to</h2>
      <ul>
        {items.map((item, i) => {
          const mood = foodFor(item.id)
          return (
            <li key={item.id} style={{ '--i': i }}>
              <span className="your-yeses-picture">
                {mood ? <img src={mood.url} alt="" /> : <RisoImage cuisine={item} size="thumb" />}
              </span>
              {item.name}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default YourYeses
