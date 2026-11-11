import { cuisineStyle } from '../../delivery-riso/cuisineThemes'
import RisoImage from './RisoImage'

// A tied cuisine in its own colour with its small floating image. A button when it can be picked.
function CuisineRow({ cuisine, onPick }) {
  const content = (
    <>
      <RisoImage cuisine={cuisine} size="small" />
      <span className="cuisine-row-name">{cuisine.name}</span>
    </>
  )
  return onPick ? (
    <button type="button" className="cuisine-row" style={cuisineStyle(cuisine)} onClick={() => onPick(cuisine)}>
      {content}
    </button>
  ) : (
    <div className="cuisine-row" style={cuisineStyle(cuisine)}>
      {content}
    </div>
  )
}

export default CuisineRow
