import { useEffect, useRef, useState, type FormEvent } from 'react'
import CaseHeader from './CaseHeader'
import {
  countFilledDetails,
  emptyDetails,
  type CaseDetails,
  type DetailSuggestions,
} from './details'
// The styles are still in ImageFlow.css (image-flow-* and risk-matrix classes), like CaseHeader.
import '../ImageFlow.css'

/**
 * "Add details": the step where the image flow and the voice flow come together.
 * Collects discipline, design phase, severity (probability × consequence), the regulation
 * deviated from and an optional note. Each flow keeps the values and passes them back in.
 * The data type and helpers are in details.ts.
 */

// Codes follow the role abbreviations in the Turnip intro.
const disciplines = ['ARK', 'RIB', 'RIV', 'RIE', 'RIBr', 'RIAku', 'RIG', 'Other']
const phases = ['Concept', 'Preliminary design', 'Detailed design', 'Construction']
const levels = ['Low', 'Medium', 'High']

type DetailsStepProps = {
  /** Fills the form again, for example when the user comes back from the next step. */
  initialDetails?: CaseDetails | null
  /** Optional suggested discipline and phase. Fills only fields that are still empty. */
  suggestions?: DetailSuggestions
  /** Percentage for the progress ring, given how many detail fields are filled in.
   * Each flow counts its own fields and steps, so the flow supplies this. */
  progress: (filledDetailFields: number) => number
  /** Gets the current values, so they can be shown again if the user comes back. */
  onBack: (current: CaseDetails) => void
  onNext: (details: CaseDetails) => void
}

export default function DetailsStep({
  initialDetails,
  suggestions = {},
  progress,
  onBack,
  onNext,
}: DetailsStepProps) {
  // Start from earlier values; fill still-empty discipline and phase with the suggestions.
  const [details, setDetails] = useState<CaseDetails>(() => {
    const start = initialDetails ?? emptyDetails
    return {
      ...start,
      discipline: start.discipline || suggestions.discipline || '',
      phase: start.phase || suggestions.phase || '',
    }
  })
  // A field shows "Suggested" while it still has the suggested value; choosing another removes it.
  const disciplineSuggested =
    Boolean(suggestions.discipline) && details.discipline === suggestions.discipline
  const phaseSuggested = Boolean(suggestions.phase) && details.phase === suggestions.phase
  const [riskError, setRiskError] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move focus to the heading when the step opens, so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  function update(change: Partial<CaseDetails>) {
    setDetails((current) => ({ ...current, ...change }))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked the dropdowns
    if (!details.probability || !details.consequence) {
      setRiskError('Choose a square in the risk matrix.')
      return
    }
    onNext(details)
  }

  return (
    <main className="workspace-main image-flow" aria-labelledby="details-step-title">
      <CaseHeader onBack={() => onBack(details)} percent={progress(countFilledDetails(details))} />

      <h1 id="details-step-title" ref={headingRef} tabIndex={-1}>
        Add details
      </h1>
      <p className="workspace-intro">
        Tell us where in the project the deviation belongs and how serious it is.
      </p>

      <form className="image-flow-form" onSubmit={handleSubmit}>
        <div className="login-field">
          <label htmlFor="details-step-discipline">
            Discipline
            {disciplineSuggested && <span className="image-flow-suggested">Suggested</span>}
          </label>
          <select
            id="details-step-discipline"
            required
            value={details.discipline}
            onChange={(event) => update({ discipline: event.target.value })}
          >
            <option value="" disabled>
              Choose discipline
            </option>
            {disciplines.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>

        <div className="login-field">
          <label htmlFor="details-step-phase">
            Design phase
            {phaseSuggested && <span className="image-flow-suggested">Suggested</span>}
          </label>
          <select
            id="details-step-phase"
            required
            value={details.phase}
            onChange={(event) => update({ phase: event.target.value })}
          >
            <option value="" disabled>
              Choose phase
            </option>
            {phases.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>

        {/* Severity has no default on purpose: a pre-selected "Medium" tends to be left as it is. */}
        <fieldset className="image-flow-risk">
          <legend>
            Risk matrix <span className="image-flow-required" aria-hidden="true">*</span>
          </legend>
          <p className="image-flow-hint">
            Click one square. It sets probability and consequence at the same time.
          </p>

          <RiskMatrix
            probability={details.probability}
            consequence={details.consequence}
            onChoose={(probability, consequence) => {
              update({ probability, consequence })
              setRiskError('')
            }}
          />

          <p className="image-flow-hint">↑ Probability · Consequence →</p>

          {details.probability && details.consequence && (
            <p className="image-flow-risk-chosen" role="status">
              Selected: Probability {details.probability} × Consequence {details.consequence}
            </p>
          )}
          {riskError && (
            <p className="image-flow-error" role="alert">
              {riskError}
            </p>
          )}
        </fieldset>

        <div className="login-field">
          <label htmlFor="details-step-regulation">Regulation deviated from (optional)</label>
          <input
            id="details-step-regulation"
            type="text"
            placeholder="e.g. TEK17 §12-9"
            value={details.regulation}
            onChange={(event) => update({ regulation: event.target.value })}
          />
        </div>

        <div className="login-field">
          <label htmlFor="details-step-note">Additional note (optional)</label>
          <textarea
            id="details-step-note"
            rows={3}
            value={details.note}
            onChange={(event) => update({ note: event.target.value })}
          />
        </div>

        <button className="primary-button image-flow-next" type="submit">
          Next
        </button>
      </form>
    </main>
  )
}

/** Score 0–4 from the two levels: low = green, middle = yellow, high = red. */
function riskColour(probability: string, consequence: string) {
  const score = levels.indexOf(probability) + levels.indexOf(consequence)
  return score <= 1 ? 'low' : score === 2 ? 'medium' : 'high'
}

type RiskMatrixProps = {
  probability: string
  consequence: string
  onChoose: (probability: string, consequence: string) => void
}

/** 3×3 risk matrix: one click sets probability (rows) and consequence (columns). */
function RiskMatrix({ probability, consequence, onChoose }: RiskMatrixProps) {
  const rows = [...levels].reverse() // High at the top, like a normal risk matrix

  return (
    <div className="risk-matrix">
      {rows.map((rowLevel) => (
        <div className="risk-matrix-row" key={rowLevel}>
          <span className="risk-matrix-label">{rowLevel}</span>
          {levels.map((colLevel) => {
            const selected = probability === rowLevel && consequence === colLevel
            return (
              <button
                key={colLevel}
                type="button"
                className="risk-matrix-cell"
                data-risk={riskColour(rowLevel, colLevel)}
                aria-pressed={selected}
                aria-label={`Probability ${rowLevel}, consequence ${colLevel}`}
                onClick={() => onChoose(rowLevel, colLevel)}
              />
            )
          })}
        </div>
      ))}

      <div className="risk-matrix-row">
        <span className="risk-matrix-label" />
        {levels.map((colLevel) => (
          <span className="risk-matrix-label risk-matrix-col" key={colLevel}>
            {colLevel}
          </span>
        ))}
      </div>
    </div>
  )
}
