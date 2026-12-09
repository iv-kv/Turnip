import '../ImageFlow.css'

type CaseHeaderProps = {
  /** Leave out on the confirmation screen, which has no Back. */
  onBack?: () => void
  /** How complete the case is, from 0 to 100. */
  percent: number
  /** The number the backend gave the case once it is saved, e.g. "AVV-2026-0042". */
  caseNumber?: string | null
}

/** Top bar of the image and voice flow: Back button, case number and progress circle. */
export default function CaseHeader({ onBack, percent, caseNumber }: CaseHeaderProps) {
  return (
    <div className="image-flow-top">
      {onBack ? (
        <button className="text-button login-back" type="button" onClick={onBack}>
          <span aria-hidden="true">←</span> Back
        </button>
      ) : (
        <span />
      )}

      <div className="image-flow-status">
        <div className="image-flow-case">
          <span className="image-flow-case-label">Case number</span>
          {/* The case gets its number when it is saved, at the end of the flow. */}
          <span className="image-flow-case-number">
            {caseNumber ?? `AVV-${new Date().getFullYear()}-····`}
          </span>
        </div>
        <ProgressRing percent={percent} />
      </div>
    </div>
  )
}

/** Circle that fills up as the case gets more complete. */
function ProgressRing({ percent }: { percent: number }) {
  const radius = 22
  const circumference = 2 * Math.PI * radius

  return (
    <div
      className="image-flow-ring"
      role="progressbar"
      aria-label="Case progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <svg viewBox="0 0 56 56" aria-hidden="true">
        <circle className="image-flow-ring-track" cx="28" cy="28" r={radius} />
        <circle
          className="image-flow-ring-fill"
          cx="28"
          cy="28"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
        />
      </svg>
      <span>{percent}%</span>
    </div>
  )
}
