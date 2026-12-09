import { ProgressRing } from '../ImageFlow'
import '../ImageFlow.css'

type CaseHeaderProps = {
  /** Leave out on the confirmation screen, which has no Back. */
  onBack?: () => void
  /** How complete the case is, from 0 to 100. */
  percent: number
}

/** Top bar of the voice report: Back button, case number and progress circle, like ImageFlow. */
export default function CaseHeader({ onBack, percent }: CaseHeaderProps) {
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
          {/* TEMPORARY PLACEHOLDER, same as in ImageFlow.tsx: the real case number
              must come from the backend once it creates the case. */}
          <span className="image-flow-case-number">
            AVV-{new Date().getFullYear()}-····
          </span>
        </div>
        <ProgressRing percent={percent} />
      </div>
    </div>
  )
}
