import { useEffect, useState } from 'react'
import { getProjects, type Project } from './api'
import VoiceRecorder from './VoiceRecorder'
import './ManualReport.css'

type ManualReportProps = {
  onBack: () => void
}

type Step = 'project' | 'method' | 'details' | 'voice' | 'review'
type ReviewSource = 'details' | 'voice'

const locationPicks = [
  'Stairwell',
  'Shaft',
  'Corridor',
  'Roof',
  'Basement',
  'Floor',
  'Facade',
]

export default function ManualReport({ onBack }: ManualReportProps) {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [projectId, setProjectId] = useState('')
  const [location, setLocation] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [recording, setRecording] = useState<Blob | null>(null)
  const [step, setStep] = useState<Step>('project')
  const [reviewSource, setReviewSource] = useState<ReviewSource>('details')

  useEffect(() => {
    let ignore = false

    getProjects()
      .then((items) => {
        if (!ignore) setProjects(items)
      })
      .catch(() => {
        if (!ignore) setLoadFailed(true)
      })

    return () => {
      ignore = true
    }
  }, [])

  const selectedProject = projects?.find(
    (project) => String(project.id) === projectId,
  )
  const trimmedLocation = location.trim()
  const trimmedTitle = title.trim()
  const trimmedDescription = description.trim()
  const reportContext = [selectedProject?.name, trimmedLocation]
    .filter(Boolean)
    .join(' · ')
  const canReviewVoice = Boolean(trimmedTitle && recording)
  const canReviewDetails = Boolean(trimmedTitle && trimmedDescription)

  const titleField = (
    <div className="login-field">
      <label htmlFor="report-title">Title</label>
      <input
        id="report-title"
        type="text"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={200}
        placeholder="e.g. Missing safety sign"
        required
      />
    </div>
  )

  function goBack() {
    switch (step) {
      case 'project':
        onBack()
        break
      case 'method':
        setStep('project')
        break
      case 'details':
      case 'voice':
        setStep('method')
        break
      case 'review':
        setStep(reviewSource)
        break
    }
  }

  function openReview(source: ReviewSource) {
    setReviewSource(source)
    setStep('review')
  }

  return (
    <main
      className="workspace-main manual-report"
      aria-labelledby="manual-report-title"
    >
      <button className="text-button login-back" type="button" onClick={goBack}>
        <span aria-hidden="true">←</span> Back
      </button>

      <h1 id="manual-report-title">New report</h1>

      {step === 'project' && (
        <>
          <p className="workspace-intro">
            Choose a project and add a location if you know it.
          </p>

          {loadFailed ? (
            <p role="alert">Could not load projects. Go back and try again.</p>
          ) : projects === null ? (
            <p role="status">Loading projects…</p>
          ) : projects.length === 0 ? (
            <p>No projects are available.</p>
          ) : (
            <form
              className="login-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (selectedProject) setStep('method')
              }}
            >
              <div className="login-field">
                <label htmlFor="report-project">Project</label>
                <select
                  id="report-project"
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  required
                >
                  <option value="">Select a project</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="login-field">
                <label htmlFor="report-location">Location (optional)</label>
                <input
                  id="report-location"
                  type="text"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="e.g. Building A, 3rd floor"
                />
              </div>

              <fieldset className="manual-location-picks">
                <legend>Quick picks</legend>
                {locationPicks.map((place) => (
                  <button
                    key={place}
                    type="button"
                    onClick={() => setLocation(place)}
                  >
                    {place}
                  </button>
                ))}
              </fieldset>

              <button className="primary-button" type="submit">
                Continue
              </button>
            </form>
          )}
        </>
      )}

      {step === 'method' && (
        <>
          <h2>Describe the deviation</h2>
          <p className="workspace-intro">
            Choose how you’d like to describe what happened.
          </p>

          <div className="workspace-actions">
            <button
              className="workspace-card"
              type="button"
              onClick={() => setStep('details')}
            >
              <span className="workspace-document" aria-hidden="true">✎</span>
              <span className="workspace-card-copy">
                <strong>Write a description</strong>
                <span>Type a few words about what happened.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>

            <button
              className="workspace-card"
              type="button"
              onClick={() => setStep('voice')}
            >
              <span className="workspace-document" aria-hidden="true">◉</span>
              <span className="workspace-card-copy">
                <strong>Record a voice note</strong>
                <span>Describe what happened out loud.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </>
      )}

      {step === 'voice' && (
        <>
          <h2>Record a voice note</h2>
          <p className="workspace-intro">{reportContext}</p>

          <form
            className="login-form"
            onSubmit={(event) => {
              event.preventDefault()
              if (canReviewVoice) openReview('voice')
            }}
          >
            {titleField}

            <VoiceRecorder
              recording={recording}
              onRecordingChange={setRecording}
            />

            <button
              className="primary-button"
              type="submit"
              disabled={!canReviewVoice}
            >
              Review report
            </button>

            <button
              className="text-button"
              type="button"
              onClick={() => setStep('details')}
            >
              Write a description instead
            </button>
          </form>
        </>
      )}

      {step === 'details' && (
        <>
          <h2>Report details</h2>
          <p className="workspace-intro">{reportContext}</p>

          <form
            className="login-form"
            onSubmit={(event) => {
              event.preventDefault()
              if (canReviewDetails) openReview('details')
            }}
          >
            {titleField}

            <div className="login-field">
              <label htmlFor="report-description">Description</label>
              <textarea
                id="report-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What happened? e.g. The safety sign at the entrance is missing."
                rows={4}
                required
              />
            </div>

            <button
              className="primary-button"
              type="submit"
              disabled={!canReviewDetails}
            >
              Review report
            </button>
          </form>
        </>
      )}

      {step === 'review' && (
        <>
          <h2>Review report</h2>

          <dl className="manual-report-summary">
            <dt>Project</dt>
            <dd>{selectedProject?.name}</dd>
            <dt>Location</dt>
            <dd>{trimmedLocation || 'Not provided'}</dd>
            <dt>Title</dt>
            <dd>{trimmedTitle}</dd>

            {reviewSource === 'voice' ? (
              <>
                <dt>Voice note</dt>
                <dd>Recorded. Go back to listen or record again.</dd>
              </>
            ) : (
              <>
                <dt>Description</dt>
                <dd>{trimmedDescription}</dd>
              </>
            )}
          </dl>
        </>
      )}
    </main>
  )
}