import { useProjects } from './data'
import { describePosition, type ReportLocation } from './location'

function useProjectName(projectId: number) {
  const projects = useProjects()
  return Array.isArray(projects)
    ? projects.find((project) => project.id === projectId)?.name
    : undefined
}

type LocationSummaryProps = {
  location: ReportLocation
  /** Opens the location screen again. */
  onChange: () => void
}

/** The chosen project and place, with a link to change them. Shown on the first step of a flow. */
export function LocationSummary({ location, onChange }: LocationSummaryProps) {
  const projectName = useProjectName(location.projectId)
  const where = [location.place, describePosition(location)].filter(Boolean).join(' · ')

  return (
    <div className="location-summary">
      <div>
        <span className="location-summary-label">Location</span>
        <strong>
          {projectName ?? 'Project'}
          {where && ` · ${where}`}
        </strong>
      </div>
      <button
        className="text-button"
        type="button"
        aria-label="Change project and location"
        onClick={onChange}
      >
        Change
      </button>
    </div>
  )
}

/** Project and location rows for the "Review and send" summary (inside a <dl>). */
export function LocationReviewRows({ location }: { location: ReportLocation }) {
  const projectName = useProjectName(location.projectId)
  const position = describePosition(location)

  return (
    <>
      <dt>Project</dt>
      <dd>{projectName ?? '…'}</dd>
      {location.place && (
        <>
          <dt>Where on site</dt>
          <dd>{location.place}</dd>
        </>
      )}
      {position && (
        <>
          <dt>Position</dt>
          <dd>{position}</dd>
        </>
      )}
    </>
  )
}
