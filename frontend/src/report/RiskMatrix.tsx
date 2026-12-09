import { riskLevels, type RiskLevel } from './options'

/** Score 2–6 from the two levels: low = green, middle = yellow, high = red. */
function riskColour(probability: RiskLevel, consequence: RiskLevel) {
  const score = probability + consequence
  return score <= 3 ? 'low' : score === 4 ? 'medium' : 'high'
}

type RiskMatrixProps = {
  probability: RiskLevel | null
  consequence: RiskLevel | null
  onChoose: (probability: RiskLevel, consequence: RiskLevel) => void
}

/**
 * 3×3 risk matrix: one click sets probability (rows) and consequence (columns).
 * Shared by the design details form and the general details form.
 * The styles are in ImageFlow.css (risk-matrix classes).
 */
export default function RiskMatrix({ probability, consequence, onChoose }: RiskMatrixProps) {
  const rows = [...riskLevels].reverse() // High at the top, like a normal risk matrix

  return (
    <div className="risk-matrix">
      {rows.map((row) => (
        <div className="risk-matrix-row" key={row.value}>
          <span className="risk-matrix-label">{row.label}</span>
          {riskLevels.map((col) => {
            const selected = probability === row.value && consequence === col.value
            return (
              <button
                key={col.value}
                type="button"
                className="risk-matrix-cell"
                data-risk={riskColour(row.value, col.value)}
                aria-pressed={selected}
                aria-label={`Probability ${row.label}, consequence ${col.label}`}
                onClick={() => onChoose(row.value, col.value)}
              />
            )
          })}
        </div>
      ))}

      <div className="risk-matrix-row">
        <span className="risk-matrix-label" />
        {riskLevels.map((col) => (
          <span className="risk-matrix-label risk-matrix-col" key={col.value}>
            {col.label}
          </span>
        ))}
      </div>
    </div>
  )
}