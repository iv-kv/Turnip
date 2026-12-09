import { useEffect, useRef, useState } from 'react'
import VoiceRecorder from '../VoiceRecorder'
import CaseHeader from './CaseHeader'
import { voiceProgress } from './progress'
import ProjectPicker from './ProjectPicker'
import { sourceOptions, type ReportSource } from './sources'
import '../ManualReport.css'
import './VoiceReport.css'

export type { ReportSource }

/** What "Voice note 1" hands over to the next step of the voice report flow. */
export type VoiceNoteDraft = {
  projectId: number
  source: ReportSource
  title: string
  /** When the deviation happened, as an ISO 8601 string. */
  occurredAt: string
  recording: Blob
}

type VoiceNoteStepProps = {
  /** Fills the form again, for example when the user comes back from Voice note 2. */
  initialDraft?: VoiceNoteDraft | null
  onBack: () => void
  onNext: (draft: VoiceNoteDraft) => void
}

/** Formats a date as the local "YYYY-MM-DDTHH:mm" text a datetime-local input expects. */
function toDateTimeInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

/** Voice note 1: source, title, time and a voice recording of the deviation. */
export default function VoiceNoteStep({ initialDraft, onBack, onNext }: VoiceNoteStepProps) {
  const [projectId, setProjectId] = useState<number | null>(initialDraft?.projectId ?? null)
  const [source, setSource] = useState<ReportSource | ''>(initialDraft?.source ?? '')
  const [title, setTitle] = useState(initialDraft?.title ?? '')
  const [occurredAt, setOccurredAt] = useState(() =>
    toDateTimeInputValue(initialDraft ? new Date(initialDraft.occurredAt) : new Date()),
  )
  const [recording, setRecording] = useState<Blob | null>(initialDraft?.recording ?? null)
  const [autoReview, setAutoReview] = useState(false)
  const [isRecorderBusy, setIsRecorderBusy] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move keyboard and screen reader focus to the heading when the screen opens.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const trimmedTitle = title.trim()
  const occurredDate = new Date(occurredAt)
  const hasValidDate = occurredAt !== '' && !Number.isNaN(occurredDate.getTime())

  useEffect(() => {
    if (!autoReview || !projectId || !source || !trimmedTitle || !hasValidDate || !recording) return

    onNext({
      projectId,
      source,
      title: trimmedTitle,
      occurredAt: new Date(occurredAt).toISOString(),
      recording,
    })
  }, [autoReview, projectId, source, trimmedTitle, hasValidDate, occurredAt, recording, onNext])

  const missing = [
    !projectId && 'a project',
    !source && 'a source',
    !trimmedTitle && 'a title',
    !hasValidDate && 'a date and time',
    !recording && 'a voice recording',
  ].filter(Boolean)
  const canContinue = missing.length === 0 && !isRecorderBusy
  const filledFields = [source, trimmedTitle, hasValidDate, recording].filter(Boolean).length

  return (
    <main
      className="workspace-main home-main manual-report voice-report"
      aria-labelledby="voice-note-title"
    >
      <CaseHeader onBack={onBack} percent={voiceProgress(filledFields, 0)} />

      <h1 id="voice-note-title" ref={headingRef} tabIndex={-1}>
        New deviation
      </h1>
      <p className="workspace-intro">Say what happened, and add where it came from.</p>

      <form
        className="login-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!canContinue || !projectId || !source || !trimmedTitle || !hasValidDate || !recording) return
          onNext({
            projectId,
            source,
            title: trimmedTitle,
            occurredAt: occurredDate.toISOString(),
            recording,
          })
        }}
      >
        <ProjectPicker id="voice-note-project" value={projectId} onChange={setProjectId} />

        <div className="login-field">
          <label htmlFor="voice-note-source">Source</label>
          <select
            id="voice-note-source"
            value={source}
            onChange={(event) => setSource(event.target.value as ReportSource | '')}
            required
          >
            <option value="">Select a source</option>
            {sourceOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="login-field">
          <label htmlFor="voice-note-title-input">Title</label>
          <input
            id="voice-note-title-input"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={200}
            placeholder="e.g. Wrong beam dimension in drawing A-101"
            required
          />
        </div>

        <div className="login-field">
          <label htmlFor="voice-note-occurred-at">Date and time</label>
          <input
            id="voice-note-occurred-at"
            type="datetime-local"
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
            required
          />
        </div>

        <section aria-labelledby="voice-note-recording-heading">
          <h2 id="voice-note-recording-heading">Voice note</h2>
          <VoiceRecorder
            variant="circle"
            recording={recording}
            onBusyChange={setIsRecorderBusy}
            onRecordingChange={(clip, reachedLimit) => {
              setRecording(clip)
              setAutoReview(Boolean(clip && reachedLimit))
            }}
          />
          {autoReview && !canContinue && (
            <p role="status">
              Recording stopped at 2:00. Fill in the required fields to continue.
            </p>
          )}
        </section>

        <button
          className="primary-button"
          type="submit"
          disabled={!canContinue}
          aria-describedby={!canContinue ? 'voice-note-next-hint' : undefined}
        >
          Review transcript
        </button>

        {!canContinue && (
          <p id="voice-note-next-hint" className="manual-review-hint">
            {isRecorderBusy
              ? 'Finish recording to review the transcript.'
              : "Add " + missing.join(', ').replace(/, ([^,]*)$/, ' and $1') + " to continue."}
          </p>
        )}
      </form>
    </main>
  )
}
