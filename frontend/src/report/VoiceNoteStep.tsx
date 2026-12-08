import { useEffect, useRef, useState } from 'react'
import VoiceRecorder from '../VoiceRecorder'
import '../ManualReport.css'

export type ReportSource =
  | 'own_observation'
  | 'letter_or_email'
  | 'colleague'
  | 'client'
  | 'audit'
  | 'other'

/** What "Voice note 1" hands over to the next step of the voice report flow. */
export type VoiceNoteDraft = {
  source: ReportSource
  title: string
  /** When the deviation happened, as an ISO 8601 string. */
  occurredAt: string
  recording: Blob
}

type VoiceNoteStepProps = {
  onBack: () => void
  onNext: (draft: VoiceNoteDraft) => void
}

const sourceOptions: { value: ReportSource; label: string }[] = [
  { value: 'own_observation', label: 'Own observation' },
  { value: 'letter_or_email', label: 'Letter or email' },
  { value: 'colleague', label: 'Colleague' },
  { value: 'client', label: 'Client' },
  { value: 'audit', label: 'Audit' },
  { value: 'other', label: 'Other' },
]

/** Formats a date as the local "YYYY-MM-DDTHH:mm" text a datetime-local input expects. */
function toDateTimeInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

/** Voice note 1: source, title, time and a voice recording of the deviation. */
export default function VoiceNoteStep({ onBack, onNext }: VoiceNoteStepProps) {
  const [source, setSource] = useState<ReportSource | ''>('')
  const [title, setTitle] = useState('')
  const [occurredAt, setOccurredAt] = useState(() => toDateTimeInputValue(new Date()))
  const [recording, setRecording] = useState<Blob | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move keyboard and screen reader focus to the heading when the screen opens.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const trimmedTitle = title.trim()
  const occurredDate = new Date(occurredAt)
  const hasValidDate = occurredAt !== '' && !Number.isNaN(occurredDate.getTime())

  const missing = [
    !source && 'a source',
    !trimmedTitle && 'a title',
    !hasValidDate && 'a date and time',
    !recording && 'a voice recording',
  ].filter(Boolean)
  const canContinue = missing.length === 0

  return (
    <main className="workspace-main home-main manual-report" aria-labelledby="voice-note-title">
      <button className="text-button login-back" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span> Back
      </button>

      <h1 id="voice-note-title" ref={headingRef} tabIndex={-1}>
        New deviation
      </h1>
      <p className="workspace-intro">Say what happened, and add where it came from.</p>

      <form
        className="login-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!source || !trimmedTitle || !hasValidDate || !recording) return
          onNext({
            source,
            title: trimmedTitle,
            occurredAt: occurredDate.toISOString(),
            recording,
          })
        }}
      >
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
          <VoiceRecorder recording={recording} onRecordingChange={setRecording} />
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
            Add {missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} to continue.
          </p>
        )}
      </form>
    </main>
  )
}
