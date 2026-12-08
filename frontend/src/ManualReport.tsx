import { useEffect, useRef, useState } from 'react'
import {
  createDeviation,
  getProjects,
  transcribeVoiceNote,
  uploadDeviationAttachment,
  type Deviation,
  type Project,
  type SiteSpot,
} from './api'
import VoiceRecorder from './VoiceRecorder'
import VoiceNoteDetails from './VoiceNoteDetails'
import './ManualReport.css'

type ManualReportProps = {
  onBack: () => void
  onReportSent?: (report: Deviation) => void
  /** Set when the report starts from a scanned QR code: its project and
   * location are filled in and the project step is skipped. */
  spot?: SiteSpot
}

type Step = 'project' | 'method' | 'details' | 'voice-details' | 'review' | 'sent'

type Photo = {
  id: number
  file: File
}

type PendingUpload = {
  file: Blob
  filename: string
}

type Submission = {
  report: Deviation
  remainingUploads: PendingUpload[]
}

const locationPicks = [
  'Stairwell',
  'Shaft',
  'Corridor',
  'Roof',
  'Basement',
  'Floor',
  'Facade',
]

const maxPhotos = 5
const maxFileSize = 10 * 1024 * 1024
const photoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic']

const audioExtensions: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'mp4',
  'audio/ogg': 'ogg',
}

function MediaPreview({ file }: { file: Blob }) {
  const mediaRef = useRef<HTMLImageElement | HTMLAudioElement | null>(null)
  const isAudio = !(file instanceof File)

  useEffect(() => {
    const media = mediaRef.current
    if (!media) return

    const url = URL.createObjectURL(file)
    media.src = url

    return () => URL.revokeObjectURL(url)
  }, [file])

  if (isAudio) {
    return (
      <audio
        ref={(element) => {
          mediaRef.current = element
        }}
        controls
        aria-label="Voice note"
      />
    )
  }

  return (
    <img
      ref={(element) => {
        mediaRef.current = element
      }}
      alt={file.name}
    />
  )
}

export default function ManualReport({
  onBack,
  onReportSent,
  spot,
}: ManualReportProps) {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [projectId, setProjectId] = useState('')
  const [location, setLocation] = useState(spot?.label ?? '')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [additionalNote, setAdditionalNote] = useState('')
  const [recording, setRecording] = useState<Blob | null>(null)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [transcriptionError, setTranscriptionError] = useState('')
  const transcriptionRequest = useRef<symbol | null>(null)
  const [newTranscript, setNewTranscript] = useState('')
  const latestDescription = useRef('')
  const lastAutomaticTranscript = useRef<string | null>(null)
  const lastTranscribedRecording = useRef<Blob | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [step, setStep] = useState<Step>(spot ? 'method' : 'project')
  const [reviewFrom, setReviewFrom] = useState<'details' | 'voice-details'>('details')
  const [photoError, setPhotoError] = useState('')
  const [sendError, setSendError] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [hasSavedReport, setHasSavedReport] = useState(false)

  const photoDialog = useRef<HTMLDialogElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)
  const nextPhotoId = useRef(0)
  const sending = useRef(false)
  const submission = useRef<Submission | null>(null)

  useEffect(() => {
    // A QR spot already says which project it is.
    if (spot) return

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
  }, [spot])

  const selectedProject =
    spot?.project ?? projects?.find((project) => String(project.id) === projectId)
  const trimmedLocation = location.trim()
  const trimmedTitle = title.trim()
  const trimmedDescription = description.trim()
  const reportContext = [selectedProject?.name, trimmedLocation]
    .filter(Boolean)
    .join(' · ')
  const hasContent = Boolean(trimmedDescription || recording || photos.length)
  const audioType = recording?.type.split(';')[0].trim().toLowerCase() ?? ''
  const audioExtension = audioExtensions[audioType]
  const audioError = recording
    ? recording.size === 0
      ? 'The voice note is empty. Please record it again.'
      : recording.size > maxFileSize
        ? 'The voice note is over 10 MB. Please record a shorter one.'
        : !audioExtension
          ? 'This audio format is unsupported. Try another browser.'
          : ''
    : ''
  const canReview = Boolean(selectedProject && trimmedTitle && hasContent && !audioError)
  const reviewHint =
    audioError ||
    (!trimmedTitle && !hasContent
      ? 'Add a title and at least one description, voice note, or photo.'
      : !trimmedTitle
        ? 'Add a title to continue.'
        : 'Add a description, voice note, or photo to continue.')

  function updateDescription(value: string) {
    latestDescription.current = value
    setDescription(value)
  }

  function applyTranscript(text: string) {
    lastAutomaticTranscript.current = text
    updateDescription(text)
    setNewTranscript('')
  }

  function changeRecording(nextRecording: Blob | null) {
    lastTranscribedRecording.current = null
    setNewTranscript('')
    transcriptionRequest.current = null
    setIsTranscribing(false)
    setTranscriptionError('')
    setRecording(nextRecording)
  }

  async function transcribeRecording() {
    if (!recording || !audioExtension || audioError || transcriptionRequest.current) return

    const requestId = Symbol()
    transcriptionRequest.current = requestId
    setTranscriptionError('')
    setIsTranscribing(true)

    try {
      const { text } = await transcribeVoiceNote(
        recording,
        `voice-note.${audioExtension}`,
      )
      if (transcriptionRequest.current !== requestId) return

      const transcript = text.trim()
      if (!transcript) throw new Error('Empty transcription')

      const nextText = transcript.slice(0, 2000)
      const currentText = latestDescription.current
      lastTranscribedRecording.current = recording

      if (!currentText.trim() || currentText === lastAutomaticTranscript.current) {
        applyTranscript(nextText)
      } else {
        setNewTranscript(nextText)
      }
    } catch {
      if (transcriptionRequest.current === requestId) {
        setTranscriptionError(
          'Could not transcribe the recording. Try again or type the description yourself.',
        )
      }
    } finally {
      if (transcriptionRequest.current === requestId) {
        transcriptionRequest.current = null
        setIsTranscribing(false)
      }
    }
  }

  function goBack() {
    if (sending.current || (step === 'review' && submission.current)) return

    switch (step) {
      case 'project':
      case 'sent':
        onBack()
        break
      case 'method':
        if (spot) onBack()
        else setStep('project')
        break
      case 'details':
        setStep('method')
        break
      case 'voice-details':
        setStep('details')
        break
      case 'review':
        setStep(reviewFrom)
        break
    }
  }

  function addPhotos(input: HTMLInputElement) {
    const files = Array.from(input.files ?? [])
    input.value = ''

    if (files.length === 0) return

    const availableSlots = maxPhotos - photos.length
    const validFiles = files.filter(
      (file) =>
        photoTypes.includes(file.type.toLowerCase()) &&
        file.size > 0 &&
        file.size <= maxFileSize,
    )
    const accepted = validFiles.slice(0, availableSlots)

    const messages: string[] = []
    if (validFiles.length !== files.length) {
      messages.push('Choose JPEG, PNG, WebP or HEIC photos up to 10 MB each.')
    }
    if (validFiles.length > availableSlots) {
      messages.push('You can add up to 5 photos.')
    }
    setPhotoError(messages.join(' '))

    const attachments = accepted.map((file) => ({
      id: nextPhotoId.current++,
      file,
    }))
    setPhotos((current) => [...current, ...attachments])
  }

  async function sendReport() {
    if (sending.current || !canReview || !selectedProject) return

    sending.current = true
    setIsSending(true)
    setSendError('')

    let completedReport: Deviation | undefined

    try {
      if (!submission.current) {
        const remainingUploads: PendingUpload[] = photos.map(({ file }) => ({
          file,
          filename: file.name,
        }))

        if (recording && audioExtension) {
          remainingUploads.push({
            file: new Blob([recording], { type: audioType }),
            filename: `voice-note.${audioExtension}`,
          })
        }

        const report = await createDeviation({
          project_id: selectedProject.id,
          title: trimmedTitle,
          description: trimmedDescription || undefined,
          additional_note: additionalNote.trim() || undefined,
          location: trimmedLocation || undefined,
          // The spot's GPS point, when the QR spot has one.
          latitude: spot?.latitude ?? undefined,
          longitude: spot?.longitude ?? undefined,
        })

        submission.current = { report, remainingUploads }
        setHasSavedReport(true)
      }

      const current = submission.current

      while (current.remainingUploads.length > 0) {
        const { file, filename } = current.remainingUploads[0]
        const attachment = await uploadDeviationAttachment(
          current.report.id,
          file,
          filename,
        )

        current.report = {
          ...current.report,
          attachments: [...current.report.attachments, attachment],
        }
        current.remainingUploads.shift()
      }

      completedReport = current.report
    } catch (error) {
      const detail = error instanceof Error && error.message
        ? ` ${error.message}`
        : ''

      setSendError(
        submission.current
          ? `The report was saved, but an attachment could not be uploaded.${detail} Try again to finish the remaining uploads.`
          : `The report could not be saved.${detail}`,
      )
    } finally {
      sending.current = false
      setIsSending(false)
    }

    if (completedReport) {
      setStep('sent')
      onReportSent?.(completedReport)
    }
  }

  function renderPhotos(editable: boolean) {
    if (photos.length === 0) return null

    return (
      <ul className="manual-photo-grid" aria-label="Report photos">
        {photos.map(({ id, file }, index) => (
          <li key={id}>
            <MediaPreview file={file} />
            {editable && (
              <button
                className="text-button"
                type="button"
                aria-label={`Remove photo ${index + 1}`}
                onClick={() => {
                  setPhotos((current) => current.filter((photo) => photo.id !== id))
                  setPhotoError('')
                }}
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <main
      className="workspace-main manual-report"
      aria-labelledby="manual-report-title"
    >
      {step !== 'sent' && (
        <button
          className="text-button login-back"
          type="button"
          onClick={goBack}
          disabled={isSending || (step === 'review' && hasSavedReport)}
        >
          <span aria-hidden="true">←</span> Back
        </button>
      )}

      <h1 id="manual-report-title">
        {step === 'sent' ? 'Report sent' : 'New report'}
      </h1>

      <input
        ref={cameraInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,.heic"
        capture="environment"
        hidden
        onChange={(event) => addPhotos(event.currentTarget)}
      />

      <input
        ref={galleryInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,.heic"
        multiple
        hidden
        onChange={(event) => addPhotos(event.currentTarget)}
      />

      <dialog
        ref={photoDialog}
        className="profile-dialog"
        aria-labelledby="photo-picker-title"
      >
        <h2 id="photo-picker-title">Add photos</h2>

        <div className="manual-photo-options">
          <button
            className="primary-button"
            type="button"
            onClick={() => {
              photoDialog.current?.close()
              cameraInput.current?.click()
            }}
          >
            Take a photo
          </button>

          <button
            className="primary-button"
            type="button"
            onClick={() => {
              photoDialog.current?.close()
              galleryInput.current?.click()
            }}
          >
            Choose from gallery
          </button>

          <form method="dialog">
            <button className="text-button" type="submit">Cancel</button>
          </form>
        </div>
      </dialog>

      {step === 'project' && (
        <>
          <p className="workspace-intro">
            Select a project and add an optional location.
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
                  maxLength={200}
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

              <button className="primary-button" type="submit">Continue</button>
            </form>
          )}
        </>
      )}

      {step === 'method' && (
        <>
          {spot && (
            <p className="manual-report-spot" role="status">
              <span>From QR code</span>
              <strong>{reportContext}</strong>
            </p>
          )}

          <h2>Describe the deviation</h2>
          <p className="workspace-intro">
            Add a description, a voice note, photos, or a combination.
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
              onClick={() => {
                setStep('details')
                requestAnimationFrame(() => {
                  document.getElementById('report-voice-heading')?.focus()
                })
              }}
            >
              <span className="workspace-document" aria-hidden="true">◉</span>
              <span className="workspace-card-copy">
                <strong>Record a voice note</strong>
                <span>Describe what happened out loud.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>

            <button
              className="workspace-card"
              type="button"
              onClick={() => {
                setStep('details')
                requestAnimationFrame(() => {
                  document.getElementById('report-add-photos')?.focus()
                  if (photos.length < maxPhotos) photoDialog.current?.showModal()
                })
              }}
            >
              <span className="workspace-document" aria-hidden="true">＋</span>
              <span className="workspace-card-copy">
                <strong>Add photos</strong>
                <span>Take a photo or choose from your gallery.</span>
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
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
              if (canReview) {
                setReviewFrom('details')
                setStep('review')
              }
            }}
          >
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

            <div className="login-field">
              <label htmlFor="report-description">Description</label>
              <textarea
                id="report-description"
                value={description}
                onChange={(event) => updateDescription(event.target.value)}
                maxLength={2000}
                placeholder="What happened?"
                rows={4}
              />
            </div>

            <section aria-labelledby="report-voice-heading">
              <h3 id="report-voice-heading" tabIndex={-1}>Voice note</h3>
              <VoiceRecorder
                recording={recording}
                onRecordingChange={changeRecording}
              />
              {recording && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => changeRecording(null)}
                >
                  Remove voice note
                </button>
              )}
            </section>

            {recording && (
              <button
                className="primary-button"
                type="button"
                onClick={() => {
                  setStep('voice-details')
                  if (recording !== lastTranscribedRecording.current) {
                    void transcribeRecording()
                  }
                }}
              >
                Add details
              </button>
            )}

            <section aria-label="Photos">
              <button
                id="report-add-photos"
                className="manual-add-photos"
                type="button"
                aria-haspopup="dialog"
                onClick={() => photoDialog.current?.showModal()}
                disabled={photos.length >= maxPhotos}
              >
                <span aria-hidden="true">＋</span>
                Add photos ({photos.length}/{maxPhotos})
              </button>

              {photoError && <p role="alert">{photoError}</p>}
              {renderPhotos(true)}
            </section>

            <button
              className="primary-button"
              type="submit"
              disabled={!canReview}
              aria-describedby={!canReview ? 'report-review-hint' : undefined}
            >
              Review report
            </button>

            {!canReview && (
              <p id="report-review-hint" className="manual-review-hint">
                {reviewHint}
              </p>
            )}
          </form>
        </>
      )}

      {step === 'voice-details' && (
        <form
          className="login-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (canReview && !isTranscribing) {
              setReviewFrom('voice-details')
              setStep('review')
            }
          }}
        >
          <VoiceNoteDetails
            description={description}
            onDescriptionChange={updateDescription}
          />
          <div className="login-field">
            <label htmlFor="voice-additional-note">
              Additional manual note (optional)
            </label>
            <textarea
              id="voice-additional-note"
              value={additionalNote}
              maxLength={2000}
              onChange={(event) => setAdditionalNote(event.target.value)}
              rows={3}
            />
          </div>

          {isTranscribing && <p role="status">Transcribing…</p>}
          {newTranscript && (
            <div>
              <p>New transcription</p>
              <p>{newTranscript}</p>
              <button
                className="text-button"
                type="button"
                onClick={() => applyTranscript(newTranscript)}
              >
                Use new transcription
              </button>
            </div>
          )}
          {transcriptionError && (
            <>
              <p role="alert">{transcriptionError}</p>
              <button
                className="text-button"
                type="button"
                onClick={() => void transcribeRecording()}
              >
                Try again
              </button>
            </>
          )}
          <button
            className="primary-button"
            type="submit"
            disabled={!canReview || isTranscribing}
          >
            Review report
          </button>
          {!canReview && <p>{reviewHint}</p>}
        </form>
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

            {trimmedDescription && (
              <>
                <dt>Description</dt>
                <dd>{trimmedDescription}</dd>
              </>
            )}

            {additionalNote.trim() && (
              <>
                <dt>Additional note</dt>
                <dd>{additionalNote.trim()}</dd>
              </>
            )}

            {recording && (
              <>
                <dt>Voice note</dt>
                <dd><MediaPreview file={recording} /></dd>
              </>
            )}

            {photos.length > 0 && (
              <>
                <dt>Photos</dt>
                <dd>{renderPhotos(false)}</dd>
              </>
            )}
          </dl>

          {sendError && <p role="alert">{sendError}</p>}

          <button
            className="primary-button"
            type="button"
            disabled={isSending || !canReview}
            onClick={sendReport}
          >
            {isSending
              ? 'Sending…'
              : hasSavedReport
                ? 'Retry uploads'
                : 'Send report'}
          </button>
        </>
      )}

      {step === 'sent' && (
        <>
          <p className="workspace-intro" role="status">
            Your report is now available in My reports.
          </p>
          <button className="primary-button" type="button" onClick={onBack}>
            Back to workspace
          </button>
        </>
      )}
    </main>
  )
}
