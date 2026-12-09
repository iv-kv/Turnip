import { useState, type FormEvent } from 'react'
import RiskMatrix from './RiskMatrix'
import { describeRisk } from './options'
import type { GeneralDetails } from './details'
import '../ImageFlow.css'

type GeneralDetailsFormProps = {
  value: GeneralDetails
  onChange: (details: GeneralDetails) => void
  /** Called when everything required is filled in. */
  onNext: () => void
}

/**
 * "Add details" for every category except design deviations (process / communication,
 * commercial, IT / tools, HSE / conduct). Built like CaseDetailsForm, so the voice flow can
 * use it too. The fields are a first version, to be reviewed with the team:
 * who or what is involved, severity (risk matrix) and an optional note.
 */
export default function GeneralDetailsForm({ value, onChange, onNext }: GeneralDetailsFormProps) {
  const [riskError, setRiskError] = useState('')

  function update(change: Partial<GeneralDetails>) {
    onChange({ ...value, ...change })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!value.probability || !value.consequence) {
      setRiskError('Choose a square in the risk matrix.')
      return
    }
    onNext()
  }

  return (
    <>
      <p className="workspace-intro">Tell us who or what is involved and how serious it is.</p>

      <form className="image-flow-form" onSubmit={handleSubmit}>
        <div className="login-field">
          <label htmlFor="general-details-involved">Who or what is involved (optional)</label>
          <input
            id="general-details-involved"
            type="text"
            maxLength={200}
            placeholder="e.g. a supplier invoice, a software licence, a subcontractor"
            value={value.involved}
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
          <label htmlFor="general-details-note">Additional note (optional)</label>
          <textarea
            id="general-details-note"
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