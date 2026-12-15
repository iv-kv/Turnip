import { useState, type FormEvent } from 'react'
import type { DetailSuggestions } from './details'
import type { SitePlace } from './location'
import {
  disciplineOptions,
  phaseOptions,
  type CaseDetails,
  type Discipline,
  type DesignPhase,
} from './options'
import UrgencyPicker from './UrgencyPicker'
import WhereOnSite from './WhereOnSite'
import '../ImageFlow.css'

type CaseDetailsFormProps = {
  value: CaseDetails
  onChange: (details: CaseDetails) => void
  /** Called when everything required is filled in. */
  onNext: () => void
  /** Discipline and phase suggested by the system (e.g. image analysis). A field shows
   * "Suggested" while it still has the suggested value. The flow pre-fills the values. */
  suggestions?: DetailSuggestions
  /** Where on site (optional), and places from earlier reports on the project. */
  site: SitePlace
  onSiteChange: (site: SitePlace) => void
  placeSuggestions: string[]
}

/**
 * Step "Add details" for design deviations. The required fields come first (discipline,
 * design phase, urgency, saved as probability × consequence), then the optional ones
 * (where on site, regulation and a note).
 */
export default function CaseDetailsForm({
  value,
  onChange,
  onNext,
  suggestions = {},
  site,
  onSiteChange,
  placeSuggestions,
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
      setRiskError('Choose how urgent it is.')
      return
    }
    onNext()
  }

  return (
    <>
      <p className="workspace-intro">
        Tell us where in the project the case belongs and how serious it is.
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

        <UrgencyPicker
          probability={value.probability}
          consequence={value.consequence}
          onChoose={(probability, consequence) => {
            update({ probability, consequence })
            setRiskError('')
          }}
          error={riskError}
        />

        <WhereOnSite
          value={site}
          onChange={onSiteChange}
          suggestions={placeSuggestions}
          suggestedPlace={suggestions.place}
        />

        <div className="login-field">
          <label htmlFor="case-regulation">
            Regulation deviated from <span className="field-optional">(optional)</span>
          </label>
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
          <label htmlFor="case-note">
            Additional note <span className="field-optional">(optional)</span>
          </label>
          <textarea
            id="case-note"
            rows={3}
            maxLength={2000}
            placeholder="e.g. who or what is involved"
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