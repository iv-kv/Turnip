import { useEffect, useRef, useState, type FormEvent } from 'react'
import CaseHeader from './CaseHeader'
import RiskMatrix from './RiskMatrix'
import {
  countFilledGeneralDetails,
  emptyGeneralDetails,
  type GeneralDetails,
} from './details'
// The styles are still in ImageFlow.css (image-flow-* and risk-matrix classes), like DetailsStep.
import '../ImageFlow.css'

/**
 * "Add details" for every category except design deviations (process / communication,
 * commercial, IT / tools, HSE / conduct). Built like DetailsStep, so the voice flow can use
 * it too. The fields are a first version, to be reviewed with the team:
 * severity (risk matrix), who or what is involved, and an optional note.
 */

type GeneralDetailsStepProps = {
  /** Fills the form again, for example when the user comes back from the next step. */
  initialDetails?: GeneralDetails | null
  /** Percentage for the progress ring, given how many required fields are filled in.
   * Each flow counts its own fields and steps, so the flow supplies this. */
  progress: (filledDetailFields: number) => number
  /** Gets the current values, so they can be shown again if the user comes back. */
  onBack: (current: GeneralDetails) => void
  onNext: (details: GeneralDetails) => void
}

export default function GeneralDetailsStep({
  initialDetails,
  progress,
  onBack,
  onNext,
}: GeneralDetailsStepProps) {
  const [details, setDetails] = useState<GeneralDetails>(initialDetails ?? emptyGeneralDetails)
  const [riskError, setRiskError] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move focus to the heading when the step opens, so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  function update(change: Partial<GeneralDetails>) {
    setDetails((current) => ({ ...current, ...change }))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!details.probability || !details.consequence) {
      setRiskError('Choose a square in the risk matrix.')
      return
    }
    onNext(details)
  }

  return (
    <main className="workspace-main image-flow" aria-labelledby="general-details-title">
      <CaseHeader
        onBack={() => onBack(details)}
        percent={progress(countFilledGeneralDetails(details))}
      />

      <h1 id="general-details-title" ref={headingRef} tabIndex={-1}>
        Add details
      </h1>
      <p className="workspace-intro">Tell us who or what is involved and how serious it is.</p>

      <form className="image-flow-form" onSubmit={handleSubmit}>
        <div className="login-field">
          <label htmlFor="general-details-involved">Who or what is involved (optional)</label>
          <input
            id="general-details-involved"
            type="text"
            maxLength={200}
            placeholder="e.g. a supplier invoice, a software licence, a subcontractor"
            value={details.involved}
            onChange={(event) => update({ involved: event.target.value })}
          />
        </div>

        {/* Severity has no default on purpose, like on the design details step. */}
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
          <label htmlFor="general-details-note">Additional note (optional)</label>
          <textarea
            id="general-details-note"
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
