import { useState, type FormEvent } from 'react'
import type { DetailSuggestions, GeneralDetails } from './details'
import type { SitePlace } from './location'
import UrgencyPicker from './UrgencyPicker'
import WhereOnSite from './WhereOnSite'
import '../ImageFlow.css'

type GeneralDetailsFormProps = {
  value: GeneralDetails
  onChange: (details: GeneralDetails) => void
  /** Called when everything required is filled in. */
  onNext: () => void
  /** Where on site (optional), and places from earlier reports on the project. */
  site: SitePlace
  onSiteChange: (site: SitePlace) => void
  placeSuggestions: string[]
  /** What the analysis suggested; here only the place is used. */
  suggestions?: DetailSuggestions
}

/**
 * "Add details" for every category except design deviations (process / communication,
 * commercial, IT / tools, HSE / conduct, unspecified): urgency (required) first, then
 * where on site and an optional note (which can say who or what is involved).
 */
export default function GeneralDetailsForm({
  value,
  onChange,
  onNext,
  site,
  onSiteChange,
  placeSuggestions,
  suggestions = {},
}: GeneralDetailsFormProps) {
  const [riskError, setRiskError] = useState('')

  function update(change: Partial<GeneralDetails>) {
    onChange({ ...value, ...change })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!value.probability || !value.consequence) {
      setRiskError('Choose how urgent it is.')
      return
    }
    onNext()
  }

  return (
    <>
      <p className="workspace-intro">Tell us how urgent it is and where it is.</p>

      <form className="image-flow-form" onSubmit={handleSubmit}>
        {/* Urgency has no default on purpose, like on the design details step. */}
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
          <label htmlFor="general-details-note">
            Additional note <span className="field-optional">(optional)</span>
          </label>
          <textarea
            id="general-details-note"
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