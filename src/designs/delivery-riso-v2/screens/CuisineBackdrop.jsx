// The full-screen colour behind the Swipe and Result screens. Its colour comes from the
// --c-bg set on the screen (cuisineStyle), and fades when the cuisine changes.
function CuisineBackdrop() {
  return <div className="cuisine-backdrop" aria-hidden="true" />
}

export default CuisineBackdrop
