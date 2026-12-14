import { urgencyOf, urgencyOptions, urgencyRisk, type RiskLevel, type Urgency } from './options'
import '../ImageFlow.css'

type UrgencyPickerProps = {
  probability: RiskLevel | null
  consequence: RiskLevel | null
  /** Called with the risk levels that the chosen urgency is saved as. */
  onChoose: (probability: RiskLevel, consequence: RiskLevel) => void
  error?: string
}

/**
 * "How urgent is it?": three choices instead of the risk matrix, because people on site
 * think in what has to happen next, not in risk scores. Each choice is saved as a fixed
 * probability × consequence (see urgencyRisk in options.ts), so older reports and filters
 * keep working.
 */
export default function UrgencyPicker({
  probability,
  consequence,
  onChoose,
  error,
}: UrgencyPickerProps) {
  const chosen: Urgency | null =
    probability && consequence ? urgencyOf(probability, consequence) : null

  return (
    <fieldset className="image-flow-group urgency-picker">
      <legend>
        How urgent is it? <span className="image-flow-required" aria-hidden="true">*</span>
      </legend>

      <div className="image-flow-options">
        {urgencyOptions.map((option) => (
          <label className="image-flow-option" key={option.value}>
            <input
              type="radio"
              name="urgency"
              value={option.value}
              required
              checked={chosen === option.value}
              onChange={() => {
                const risk = urgencyRisk(option.value)
                onChoose(risk.probability, risk.consequence)
              }}
            />
            <span className="image-flow-option-copy">
              <strong>
                <span className="urgency-dot" data-urgency={option.value} aria-hidden="true" />
                {option.label}
              </strong>
              <span>{option.hint}</span>
            </span>
          </label>
        ))}
      </div>

      {error && (
        <p className="image-flow-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}
