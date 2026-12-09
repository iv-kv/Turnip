import { usePeople } from './data'
import {
  describeCause,
  describeRisk,
  describeSolution,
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
        <dt>Discipline</dt>
        <dd>
          {labelOf(disciplineOptions, details.discipline)} ·{' '}
          {labelOf(phaseOptions, details.phase)}
        </dd>
        {details.probability && details.consequence && (
          <>
            <dt>Risk</dt>
            <dd>{describeRisk(details.probability, details.consequence)}</dd>
          </>
        )}
        <dt>Root cause</dt>
        <dd>{describeCause(action)}</dd>
        <dt>Solution</dt>
        <dd>{describeSolution(action)}</dd>
        <dt>Case officer</dt>
        <dd>{personName(Array.isArray(people) ? people : null, action.caseOfficerId)}</dd>
        {action.actions.length > 0 && (
          <>
            <dt>Follow-up actions</dt>
            <dd>{action.actions.length}</dd>
          </>
        )}
      </dl>

      {/* TEMPORARY: the follow-up ("did the solution work?", ISO 9001 clause 10.2 c/d)
          needs saved cases in the backend. Until then this is only a note. */}
      <p className="image-flow-hint">
        You can update the case later to say whether the solution worked.
      </p>

      <button className="primary-button image-flow-next" type="button" onClick={onExit}>
        Back to home
      </button>
    </>
  )
}
