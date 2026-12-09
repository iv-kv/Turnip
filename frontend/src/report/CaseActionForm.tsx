import { useRef, type FormEvent } from 'react'
import { usePeople } from './data'
import {
  actionStatusOptions,
  causeAnswers,
  causeOptions,
  labelOf,
  placeholderCause,
  placeholderSolutions,
  type ActionStatus,
  type CaseAction,
  type CauseCategory,
  type FollowUpAction,
} from './options'
import '../ImageFlow.css'

type CaseActionFormProps = {
  value: CaseAction
  onChange: (action: CaseAction) => void
  /** Called when everything required is filled in. */
  onSubmit: () => void
  isSubmitting?: boolean
  /** Why the last submit failed, shown above the button. */
  submitError?: string
  /** Show the "Solution" question. The image flow leaves it out: the solution is added
   * later, on the report page, when it is known. */
  showSolution?: boolean
}

/**
 * Step "Cause and action", shared by the image and voice flow: the root cause,
 * the chosen solution, the case officer and follow-up actions.
 */
export default function CaseActionForm({
  value,
  onChange,
  onSubmit,
  isSubmitting = false,
  submitError = '',
  showSolution = true,
}: CaseActionFormProps) {
  const people = usePeople()
  // Keys for new actions; continue after any actions already in the list.
  const nextKey = useRef(Math.max(0, ...value.actions.map((item) => item.key)) + 1)

  function update(change: Partial<CaseAction>) {
    onChange({ ...value, ...change })
  }

  function addAction() {
    const action: FollowUpAction = {
      key: nextKey.current++,
      description: '',
      ownerId: null,
      deadline: '',
      status: 'not_started',
    }
    update({ actions: [...value.actions, action] })
  }

  function updateAction(key: number, change: Partial<FollowUpAction>) {
    update({
      actions: value.actions.map((item) => (item.key === key ? { ...item, ...change } : item)),
    })
  }

  function removeAction(key: number) {
    update({ actions: value.actions.filter((item) => item.key !== key) })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked the required choices
    onSubmit()
  }

  const peopleOptions = Array.isArray(people)
    ? people.map((person) => (
        <option key={person.id} value={person.id}>
          {person.name}
        </option>
      ))
    : null

  return (
    <>
      <p className="workspace-intro">
        {showSolution
          ? 'Confirm the root cause and choose how the deviation will be solved.'
          : 'Confirm the root cause and choose who will follow up the deviation.'}
      </p>

      <form className="image-flow-form" onSubmit={handleSubmit}>
        {/* 1. Root cause: suggested, then confirmed, changed or left open. */}
        <fieldset className="image-flow-group">
          <legend>
            Root cause <span className="image-flow-required" aria-hidden="true">*</span>
          </legend>
          <p className="image-flow-suggestion">
            <span className="image-flow-suggested">Suggested</span>{' '}
            {labelOf(causeOptions, placeholderCause)}
          </p>
          <p className="image-flow-hint">Is this the cause?</p>

          <div className="image-flow-pills">
            {causeAnswers.map((answer) => (
              <label className="image-flow-pill" key={answer.value}>
                <input
                  type="radio"
                  name="case-cause-answer"
                  value={answer.value}
                  required
                  checked={value.causeAnswer === answer.value}
                  onChange={() => update({ causeAnswer: answer.value })}
                />
                <span>{answer.label}</span>
              </label>
            ))}
          </div>

          {value.causeAnswer === 'change' && (
            <div className="login-field">
              <label htmlFor="case-cause-category">Main cause</label>
              <select
                id="case-cause-category"
                required
                value={value.causeCategory}
                onChange={(event) =>
                  update({ causeCategory: event.target.value as CauseCategory })
                }
              >
                <option value="" disabled>
                  Choose main cause
                </option>
                {causeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {value.causeAnswer === 'change' && value.causeCategory === 'other' && (
            <div className="login-field">
              <label htmlFor="case-other-cause">Describe the cause</label>
              <input
                id="case-other-cause"
                type="text"
                required
                maxLength={500}
                placeholder="What caused the deviation?"
                value={value.otherCause}
                onChange={(event) => update({ otherCause: event.target.value })}
              />
            </div>
          )}
        </fieldset>

        {/* 2. Solution: pick a suggestion from similar cases, or write your own. */}
        {showSolution && (
          <fieldset className="image-flow-group">
            <legend>
              Solution <span className="image-flow-required" aria-hidden="true">*</span>
            </legend>
            <p className="image-flow-hint">
              Suggestions from similar deviations. Choose the one you will try.
            </p>

            <div className="image-flow-options">
              {placeholderSolutions.map((item) => (
                <label className="image-flow-option" key={item.id}>
                  <input
                    type="radio"
                    name="case-solution"
                    value={item.id}
                    required
                    checked={value.solution === item.id}
                    onChange={() => update({ solution: item.id })}
                  />
                  <span className="image-flow-option-copy">
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </span>
                </label>
              ))}

              <label className="image-flow-option">
                <input
                  type="radio"
                  name="case-solution"
                  value="own"
                  required
                  checked={value.solution === 'own'}
                  onChange={() => update({ solution: 'own' })}
                />
                <span className="image-flow-option-copy">
                  <strong>None of these</strong>
                  <span>Describe your own solution.</span>
                </span>
              </label>
            </div>

            {value.solution === 'own' && (
              <div className="login-field">
                <label htmlFor="case-own-solution">Your solution</label>
                <textarea
                  id="case-own-solution"
                  rows={3}
                  required
                  maxLength={500}
                  value={value.ownSolution}
                  onChange={(event) => update({ ownSolution: event.target.value })}
                />
              </div>
            )}
          </fieldset>
        )}

        {/* 3. Case officer: who follows the case up. */}
        <div className="login-field">
          <label htmlFor="case-officer">Case officer</label>
          <select
            id="case-officer"
            required
            disabled={!peopleOptions}
            value={value.caseOfficerId ?? ''}
            onChange={(event) => update({ caseOfficerId: Number(event.target.value) })}
          >
            <option value="" disabled>
              {people === null ? 'Loading people…' : 'Choose case officer'}
            </option>
            {peopleOptions}
          </select>
          {people === 'error' && (
            <p className="image-flow-error" role="alert">
              Could not load your colleagues. Reload the page to try again.
            </p>
          )}
        </div>

        {/* 4. Follow-up actions (optional): who does what, by when. */}
        <fieldset className="image-flow-group">
          <legend>Follow-up actions (optional)</legend>

          {value.actions.length > 0 && (
            <ul className="image-flow-actions">
              {value.actions.map((item, index) => (
                <li className="image-flow-action" key={item.key}>
                  <div className="login-field image-flow-action-description">
                    <input
                      type="text"
                      required
                      maxLength={500}
                      aria-label={`Action ${index + 1}: description`}
                      placeholder="What needs to be done?"
                      value={item.description}
                      onChange={(event) =>
                        updateAction(item.key, { description: event.target.value })
                      }
                    />
                  </div>
                  <div className="login-field">
                    <select
                      aria-label={`Action ${index + 1}: owner`}
                      value={item.ownerId ?? ''}
                      onChange={(event) =>
                        updateAction(item.key, {
                          ownerId: event.target.value ? Number(event.target.value) : null,
                        })
                      }
                    >
                      <option value="">Owner</option>
                      {peopleOptions}
                    </select>
                  </div>
                  <div className="login-field">
                    <input
                      type="date"
                      aria-label={`Action ${index + 1}: deadline`}
                      value={item.deadline}
                      onChange={(event) => updateAction(item.key, { deadline: event.target.value })}
                    />
                  </div>
                  <div className="login-field">
                    <select
                      aria-label={`Action ${index + 1}: status`}
                      value={item.status}
                      onChange={(event) =>
                        updateAction(item.key, { status: event.target.value as ActionStatus })
                      }
                    >
                      {actionStatusOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    className="text-button image-flow-action-remove"
                    type="button"
                    aria-label={`Remove action ${index + 1}`}
                    onClick={() => removeAction(item.key)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button className="text-button image-flow-add" type="button" onClick={addAction}>
            + New action
          </button>
        </fieldset>

        {submitError && (
          <p className="image-flow-error" role="alert">
            {submitError}
          </p>
        )}

        <button className="primary-button image-flow-next" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : 'Submit report'}
        </button>
      </form>
    </>
  )
}