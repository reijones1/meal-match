// Someone the group is waiting for, whose phone has gone quiet. Nobody is dropped unless one of the
// people waiting taps the button. The logic lives in core/hooks/useQuietPeople.
function QuietPeople({ quietPeople, droppingId, dropError, handleCarryOn }) {
  return (
    <>
      {quietPeople.map(({ id, name }) => (
        <section key={id} className="quiet-person">
          <p role="status">{name}'s phone has gone quiet.</p>
          <button type="button" className="btn btn-primary" onClick={() => handleCarryOn(id)} disabled={droppingId !== null}>
            {droppingId === id ? 'Carrying on…' : `Carry on without ${name}`}
          </button>
        </section>
      ))}
      {dropError && <p className="form-error" role="alert">{dropError}</p>}
    </>
  )
}

export default QuietPeople
