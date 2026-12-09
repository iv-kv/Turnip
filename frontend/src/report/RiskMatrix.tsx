// The 3×3 risk matrix, shared by both details steps (DetailsStep and GeneralDetailsStep).
// Styles: .risk-matrix classes in ImageFlow.css.

const levels = ['Low', 'Medium', 'High']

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
export default function RiskMatrix({ probability, consequence, onChoose }: RiskMatrixProps) {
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
