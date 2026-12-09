import { useState, type FormEvent } from 'react'
import RiskMatrix from './RiskMatrix'
import type { DetailSuggestions } from './details'
import {
  describeRisk,
  disciplineOptions,
  phaseOptions,
  type CaseDetails,
  type Discipline,
  type DesignPhase,
} from './options'
import '../ImageFlow.css'

type CaseDetailsFormProps = {
  value: CaseDetails
  onChange: (details: CaseDetails) => void
  /** Called when everything required is filled in. */
  onNext: () => void
  /** Discipline and phase suggested by the system (e.g. image analysis). A field shows
   * "Suggested" while it still has the suggested value. The flow pre-fills the values. */
  suggestions?: DetailSuggestions
}

/**
 * Step "Add details", shared by the image and voice flow: discipline, design phase,
 * severity (probability × consequence), regulation and a note.
 */
export default function CaseDetailsForm({
  value,
  onChange,
  onNext,
  suggestions = {},
}: CaseDetailsFormProps) {
  const [riskError, setRiskError] = useState('')
  const disciplineSuggested =
    Boolean(suggestions.discipline) && value.discipline === suggestions.discipline
  const phaseSuggested = Boolean(suggestions.phase) && value.phase === suggestions.phase

  function update(change: Partial<CaseDetails>) {
    onChange({ ...value, ...change })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked the dropdowns
    if (!value.probability || !value.consequence) {
      setRiskError('Choose a square in the risk matrix.')
      return
    }
    onNext()
  }

  return (
    <>
      <p className="workspace-intro">
        Tell us where in the project the deviation belongs and how serious it is.
      </p>

      <form className="image-flow-form" onSubmit={handleSubmit}>
        <div className="login-field">
          <label htmlFor="case-discipline">
            Discipline
            {disciplineSuggested && <span className="image-flow-suggested">Suggested</span>}
          </label>
          <select
            id="case-discipline"
            required
            value={value.discipline}
            onChange={(event) => update({ discipline: event.target.value as Discipline })}
          >
            <option value="" disabled>
              Choose discipline
            </option>
            {disciplineOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="login-field">
          <label htmlFor="case-phase">
            Design phase
            {phaseSuggested && <span className="image-flow-suggested">Suggested</span>}
          </label>
          <select
            id="case-phase"
            required
            value={value.phase}
            onChange={(event) => update({ phase: event.target.value as DesignPhase })}
          >
            <option value="" disabled>
              Choose phase
            </option>
            {phaseOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <fieldset className="image-flow-risk">
          <legend>
            Risk matrix <span className="image-flow-required" aria-hidden="true">*</span>
          </legend>
          <p className="image-flow-hint">
            Click one square. It sets probability and consequence at the same time.
          </p>

          <RiskMatrix
            probability={value.probability}
            consequence={value.consequence}
            onChoose={(probability, consequence) => {
              update({ probability, consequence })
              setRiskError('')
            }}
          />

          <p className="image-flow-hint">↑ Probability · Consequence →</p>

          {value.probability && value.consequence && (
            <p className="image-flow-risk-chosen" role="status">
              Selected: {describeRisk(value.probability, value.consequence)}
            </p>
          )}
          {riskError && (
            <p className="image-flow-error" role="alert">
              {riskError}
            </p>
          )}
        </fieldset>

        <div className="login-field">
          <label htmlFor="case-regulation">Regulation deviated from (optional)</label>
          <input
            id="case-regulation"
            type="text"
            maxLength={200}
            placeholder="e.g. TEK17 §12-9"
            value={value.regulation}
            onChange={(event) => update({ regulation: event.target.value })}
          />
        </div>

        <div className="login-field">
          <label htmlFor="case-note">Additional note (optional)</label>
          <textarea
            id="case-note"
            rows={3}
            maxLength={2000}
            value={value.note}
            onChange={(event) => update({ note: event.target.value })}
          />
        </div>

        <button className="primary-button image-flow-next" type="submit">
          Next
        </button>
      </form>
    </>
  )
}