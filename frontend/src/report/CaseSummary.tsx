import { usePeople } from './data'
import {
  describeCause,
  describeRisk,
  disciplineOptions,
  labelOf,
  personName,
  phaseOptions,
  type CaseAction,
  type CaseDetails,
} from './options'
import '../ImageFlow.css'

type CaseSummaryProps = {
  title: string
  details: CaseDetails
  action: CaseAction
  onExit: () => void
}

/** Confirmation screen after "Submit report", shared by the image and voice flow. */
export default function CaseSummary({ title, details, action, onExit }: CaseSummaryProps) {
  const people = usePeople()

  return (
    <>
      <p className="image-flow-thanks-note">
        Your deviation is saved in the experience bank and used to warn about similar risks
        in your next projects.
      </p>

      <dl className="image-flow-summary">
        <dt>Title</dt>
        <dd>{title}</dd>
        {details.discipline && details.phase && (
          <>
            <dt>Discipline</dt>
            <dd>
              {labelOf(disciplineOptions, details.discipline)} ·{' '}
              {labelOf(phaseOptions, details.phase)}
            </dd>
          </>
        )}
        {details.probability && details.consequence && (
          <>
            <dt>Urgency</dt>
            <dd>{describeRisk(details.probability, details.consequence)}</dd>
          </>
        )}
        <dt>Root cause</dt>
        <dd>{describeCause(action)}</dd>
        <dt>Case officer</dt>
        <dd>{personName(Array.isArray(people) ? people : null, action.caseOfficerId)}</dd>
        {action.actions.length > 0 && (
          <>
            <dt>Follow-up actions</dt>
            <dd>{action.actions.length}</dd>
          </>
        )}
      </dl>

      <p className="image-flow-hint">
        Add the solution on the report page when you know how it will be solved.
      </p>

      <button className="primary-button image-flow-next" type="button" onClick={onExit}>
        Back to home
      </button>
    </>
  )
}
