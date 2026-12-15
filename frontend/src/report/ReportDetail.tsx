import {
  Children,
  isValidElement,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
} from 'react'
import type { Deviation, CaseStatus } from '../api'
import CaseOfficerPicker from './CaseOfficerPicker'
import { categoryLabel } from './categories'
import {
  causeOptions,
  describeRisk,
  disciplineOptions,
  labelOf,
  phaseOptions,
} from './options'
import { suggestedSolutions } from './solutions'
import './ReportDetail.css'
import StatusPicker from './StatusPicker'

type ReportDetailProps = {
  report: Deviation
  /** Name of the report's project, if the projects are loaded. */
  projectName?: string
  /** Status chip shown next to the title (same text and colour as in the lists). */
  statusChip?: { label: string; tone: string }
  /** Text of the Back button ("Back to home" / "Back to all reports"). */
  backLabel: string
  onBack: () => void
  /** Saves the chosen solution for this report. Rejects with an Error if it could not. */
  onSaveSolution: (solution: string) => Promise<void>
  /** Saves a new status (and an optional solution). Rejects with an Error if it could not. */
  onChangeStatus?: (status: CaseStatus, solution?: string) => Promise<void>
  /** Admins only: saves a new case officer (null: nobody). Shows a dropdown when given. */
  onReassign?: (caseOfficerId: number | null) => Promise<void>
  /** The page heading, so Home can move focus to it when the screen opens. */
  headingRef: Ref<HTMLHeadingElement>
}

/**
 * One submitted report. Every field is shown only when the report has a value for it,
 * so legacy reports (which have no case number, discipline, cause, …) only show what
 * they have, and new fields appear by themselves once the API sends them.
 *
 * The solution is added here, after the report is submitted: the reporter often
 * doesn't know yet how the deviation will be solved when reporting it.
 */
export default function ReportDetail({
  report,
  projectName,
  statusChip,
  backLabel,
  onBack,
  onSaveSolution,
  onChangeStatus,
  onReassign,
  headingRef,
}: ReportDetailProps) {
  const [isAddingSolution, setIsAddingSolution] = useState(false)
  const [choice, setChoice] = useState('') // id of a suggestion, or 'own'
  const [ownSolution, setOwnSolution] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const photos = report.attachments.filter((item) => item.kind === 'photo')
  const voiceNotes = report.attachments.filter((item) => item.kind === 'audio')
  const hasCoordinates = report.latitude !== null && report.longitude !== null
  const risk =
    report.probability && report.consequence
      ? describeRisk(report.probability, report.consequence)
      : null

  // New cases: the root cause in words (cause_note). Older cases may also have a main
  // cause from the closed list, shown before it.
  const rootCause = [
    report.cause_category && labelOf(causeOptions, report.cause_category),
    report.cause_note,
  ]
    .filter(Boolean)
    .join(': ')

  function startAddingSolution() {
    // When updating, start from the current solution as the user's own text.
    const current = suggestedSolutions.find((item) => item.title === report.solution)
    setChoice(current ? current.id : report.solution ? 'own' : '')
    setOwnSolution(current || !report.solution ? '' : report.solution)
    setSaveError('')
    setIsAddingSolution(true)
  }

  async function handleSaveSolution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // the browser already checked that something is chosen
    const solution =
      choice === 'own'
        ? ownSolution.trim()
        : (suggestedSolutions.find((item) => item.id === choice)?.title ?? '')
    if (!solution || isSaving) return
    setIsSaving(true)
    setSaveError('')
    try {
      await onSaveSolution(solution)
      setIsAddingSolution(false)
    } catch (caught) {
      const detail = caught instanceof Error && caught.message ? ` ${caught.message}` : ''
      setSaveError(`The solution could not be saved.${detail} Try again.`)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <main className="workspace-main home-main report-detail" aria-labelledby="report-title">
      <button className="text-button login-back" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span> {backLabel}
      </button>

      <div className="report-detail-head">
        <h1 id="report-title" ref={headingRef} tabIndex={-1}>
          {report.title}
        </h1>
        <div className="report-status-row">
          {statusChip && (
            <span className="solution-status" data-status={statusChip.tone}>
              {statusChip.label}
            </span>
          )}
          {onChangeStatus && (
            <StatusPicker
              status={report.status}
              currentSolution={report.solution}
              onSave={onChangeStatus}
            />
          )}
        </div>
      </div>

      <p className="workspace-intro">
        {projectName && `${projectName} · `}
        Reported{' '}
        <time dateTime={report.created_at}>{formatDate(report.created_at)}</time>
      </p>

      {photos.length > 0 && (
        <section className="report-detail-section" aria-labelledby="report-photos-title">
          <h2 id="report-photos-title">{photos.length === 1 ? 'Image' : 'Images'}</h2>
          <div className="report-detail-photos">
            {photos.map((photo, index) => (
              <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer">
                <img src={photo.url} alt={`Image ${index + 1} of the case`} />
              </a>
            ))}
          </div>
        </section>
      )}

      {voiceNotes.length > 0 && (
        <section className="report-detail-section" aria-labelledby="report-voice-title">
          <h2 id="report-voice-title">{voiceNotes.length === 1 ? 'Voice note' : 'Voice notes'}</h2>
          {voiceNotes.map((note) => (
            <audio key={note.id} controls src={note.url} />
          ))}
        </section>
      )}

      <DetailSection title="Report">
        <Field label="Description">{report.description}</Field>
        <Field label="When it happened">
          {report.occurred_at ? formatDate(report.occurred_at, true) : null}
        </Field>
        <Field label="Location">{report.location}</Field>
        <Field label="GPS position">
          {hasCoordinates ? (
            <a
              href={`https://www.openstreetmap.org/?mlat=${report.latitude}&mlon=${report.longitude}#map=18/${report.latitude}/${report.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              {report.latitude?.toFixed(5)}, {report.longitude?.toFixed(5)}
            </a>
          ) : null}
        </Field>
        <Field label="Additional note">{report.additional_note}</Field>
      </DetailSection>

      <DetailSection title="Classification">
        <Field label="Category">{report.category && categoryLabel(report.category)}</Field>
        <Field label="Involved">{report.involved}</Field>
        <Field label="Discipline">
          {report.discipline && labelOf(disciplineOptions, report.discipline)}
        </Field>
        <Field label="Design phase">{report.phase && labelOf(phaseOptions, report.phase)}</Field>
        <Field label="Urgency">{risk}</Field>
        <Field label="Regulation">{report.regulation}</Field>
      </DetailSection>

      {report.actions.length > 0 && (
        <section className="report-detail-section" aria-labelledby="report-actions-title">
          <h2 id="report-actions-title">Follow-up actions</h2>
          <ul className="report-detail-actions">
            {report.actions.map((action) => (
              <li key={action.id}>
                <strong>{action.description}</strong>
                <span>
                  {[
                    action.owner?.name,
                    action.deadline && `Due ${formatDate(action.deadline)}`,
                    action.status,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="report-detail-section" aria-labelledby="report-solution-title">
        <h2 id="report-solution-title">Solution</h2>

        {onReassign && <CaseOfficerPicker current={report.case_officer} onSave={onReassign} />}

        {(report.solution || rootCause || (!onReassign && report.case_officer)) && (
          <dl className="report-detail-fields">
            <Field label="Root cause">{rootCause}</Field>
            {!onReassign && <Field label="Case officer">{report.case_officer?.name}</Field>}
            <Field label="Solution">{report.solution}</Field>
          </dl>
        )}

        {!report.solution && !isAddingSolution && (
          <p className="report-detail-empty">No solution added yet.</p>
        )}

        {isAddingSolution ? (
          <form className="report-solution-form" onSubmit={handleSaveSolution}>
            <fieldset className="report-solution-options">
              <legend>Choose the solution you will try</legend>
              <p className="report-detail-empty">Suggestions from similar cases.</p>

              {suggestedSolutions.map((item) => (
                <label className="report-solution-option" key={item.id}>
                  <input
                    type="radio"
                    name="report-solution"
                    value={item.id}
                    required
                    checked={choice === item.id}
                    onChange={() => setChoice(item.id)}
                  />
                  <span className="report-solution-copy">
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </span>
                </label>
              ))}

              <label className="report-solution-option">
                <input
                  type="radio"
                  name="report-solution"
                  value="own"
                  required
                  checked={choice === 'own'}
                  onChange={() => setChoice('own')}
                />
                <span className="report-solution-copy">
                  <strong>None of these</strong>
                  <span>Describe your own solution.</span>
                </span>
              </label>
            </fieldset>

            {choice === 'own' && (
              <div className="login-field">
                <label htmlFor="report-own-solution">Your solution</label>
                <textarea
                  id="report-own-solution"
                  rows={3}
                  required
                  value={ownSolution}
                  onChange={(event) => setOwnSolution(event.target.value)}
                />
              </div>
            )}

            {saveError && (
              <p className="report-detail-error" role="alert">
                {saveError}
              </p>
            )}

            <div className="report-solution-actions">
              <button className="primary-button" type="submit" disabled={isSaving}>
                {isSaving ? 'Saving…' : 'Save solution'}
              </button>
              <button
                className="text-button"
                type="button"
                disabled={isSaving}
                onClick={() => setIsAddingSolution(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button className="primary-button" type="button" onClick={startAddingSolution}>
            {report.solution ? 'Change solution' : 'Add solution'}
          </button>
        )}
      </section>
    </main>
  )
}

/** A titled list of fields. Hidden completely when none of its fields has a value. */
function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  // Look inside each <Field> to see whether it has a value.
  const hasValue = Children.toArray(children).some(
    (field) =>
      isValidElement<{ children?: ReactNode }>(field) && hasContent(field.props.children),
  )
  if (!hasValue) return null

  return (
    <section className="report-detail-section">
      <h2>{title}</h2>
      <dl className="report-detail-fields">{children}</dl>
    </section>
  )
}

/** One label + value. Renders nothing when the value is empty. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  if (!hasContent(children)) return null

  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

function hasContent(value: unknown) {
  if (value === null || value === undefined || value === false) return false
  if (typeof value === 'string') return value.trim() !== ''
  return true
}

function formatDate(value: string, withTime = false) {
  const date = new Date(value)
  return withTime ? date.toLocaleString() : date.toLocaleDateString()
}