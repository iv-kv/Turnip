import { useRef, type FormEvent } from 'react'
import { usePeople } from './data'
import {
  actionStatusOptions,
  causeAnswers,
  type ActionStatus,
  type CaseAction,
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
}

/**
 * Step "Review and send", shared by the image and voice flow: the root cause (optional,
 * suggested and editable like the title), the case officer and follow-up actions.
 * The solution is added later, on the report page.
 */
export default function CaseActionForm({
  value,
  onChange,
  onSubmit,
  isSubmitting = false,
  submitError = '',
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
        Check the root cause and choose who will follow up the deviation.
      </p>

      <form className="image-flow-form" onSubmit={handleSubmit}>
        {/* 1. Root cause (optional): pre-filled with the suggestion, like the title.
            Free text, because there are too many kinds of errors to pick from a list. */}
        <div className="login-field">
          <label htmlFor="case-root-cause">
            Root cause
            {value.causeSuggested && <span className="image-flow-suggested">Suggested</span>}
          </label>
          <input
            id="case-root-cause"
            type="text"
            maxLength={500}
            placeholder="What caused the deviation?"
            value={value.cause}
            onChange={(event) =>
              // Edited: it's the user's own cause now, so the question below is no longer needed.
              update({ cause: event.target.value, causeSuggested: false, causeAnswer: '' })
            }
          />
        </div>

        {value.causeSuggested && (
          <div className="image-flow-cause-question">
            <p className="image-flow-hint" id="case-cause-question">
              Is this the cause? If you skip this, it is saved as "Not sure yet".
            </p>
            <div className="image-flow-pills" role="radiogroup" aria-labelledby="case-cause-question">
              {causeAnswers.map((answer) => (
                <label className="image-flow-pill" key={answer.value}>
                  <input
                    type="radio"
                    name="case-cause-answer"
                    value={answer.value}
                    checked={value.causeAnswer === answer.value}
                    onChange={() => update({ causeAnswer: answer.value })}
                  />
                  <span>{answer.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* 2. Case officer: who follows the case up. */}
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
                    <legend>
            Follow-up actions <span className="field-optional">(optional)</span>
          </legend>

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