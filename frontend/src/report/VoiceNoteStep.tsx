import { useEffect, useRef, useState } from 'react'
import { analyseText, transcribeVoiceNote } from '../api'
import VoiceNoteTranscript from '../VoiceNoteTranscript'
import VoiceRecorder from '../VoiceRecorder'
import CaseHeader from './CaseHeader'
import { voiceProgress } from './progress'
import ProjectPicker from './ProjectPicker'
import { categoryOptions, type CaseCategory } from './categories'
import '../ManualReport.css'
import './VoiceReport.css'
import '../ImageFlow.css'

/** The voice entry passed to the shared report steps. */
export type VoiceNoteDraft = {
  projectId: number
  category: CaseCategory
  title: string
  /** When the deviation happened, as an ISO 8601 string. */
  occurredAt: string
  recording: Blob
  transcript: string
  additionalNote: string
}

type VoiceNoteStepProps = {
  /** Fills the form again when the user returns from the report details. */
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

export default function VoiceNoteStep({ initialDraft, onBack, onNext }: VoiceNoteStepProps) {
  const [projectId, setProjectId] = useState<number | null>(initialDraft?.projectId ?? null)
  const [category, setCategory] = useState<CaseCategory | ''>(initialDraft?.category ?? '')
  const [title, setTitle] = useState(initialDraft?.title ?? '')
  const [occurredAt, setOccurredAt] = useState(() =>
    toDateTimeInputValue(initialDraft ? new Date(initialDraft.occurredAt) : new Date()),
  )
  const [recording, setRecording] = useState<Blob | null>(initialDraft?.recording ?? null)
  const [isRecorderBusy, setIsRecorderBusy] = useState(false)
  const [transcript, setTranscript] = useState(initialDraft?.transcript ?? '')
  const [additionalNote, setAdditionalNote] = useState(initialDraft?.additionalNote ?? '')
  const transcriptEdited = useRef(Boolean(initialDraft?.transcript))
  const [keptEditedTranscript, setKeptEditedTranscript] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [transcriptionFailed, setTranscriptionFailed] = useState(false)
  const [titleSuggested, setTitleSuggested] = useState(false)
  const transcriptionRun = useRef(0)
  const titleEdited = useRef(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move keyboard and screen reader focus to the heading when the screen opens.
  useEffect(() => {
    headingRef.current?.focus()
    return () => {
      transcriptionRun.current += 1
    }
  }, [])

  async function prepareTranscript(clip: Blob) {
    const run = ++transcriptionRun.current
    setIsTranscribing(true)
    setTranscriptionFailed(false)
    setKeptEditedTranscript(false)

    try {
      const audioType = clip.type.split(';')[0].trim().toLowerCase()
      const extension = ({
        'audio/webm': 'webm',
        'audio/mp4': 'mp4',
        'audio/ogg': 'ogg',
      } as Record<string, string>)[audioType]
      if (!extension) throw new Error('Unsupported audio format')

      const { text } = await transcribeVoiceNote(clip, 'voice-note.' + extension)
      if (run !== transcriptionRun.current) return

      const preview = text.trim().slice(0, 2000)
      if (!preview) throw new Error('Empty transcription')
      if (transcriptEdited.current) {
        setKeptEditedTranscript(true)
        return
      }
      setTranscript(preview)

      if (title.trim() || titleEdited.current) return

      const suggestion = await analyseText(preview).catch(() => null)
      if (run !== transcriptionRun.current || titleEdited.current) return

      const suggestedTitle = suggestion?.title?.trim().slice(0, 200)
      if (suggestedTitle) {
        setTitle(suggestedTitle)
        setTitleSuggested(true)
      }
    } catch {
      if (run === transcriptionRun.current) setTranscriptionFailed(true)
    } finally {
      if (run === transcriptionRun.current) setIsTranscribing(false)
    }
  }

  const trimmedTitle = title.trim()
  const occurredDate = new Date(occurredAt)
  const hasValidDate = occurredAt !== '' && !Number.isNaN(occurredDate.getTime())

  const missing = [
    !projectId && 'a project',
    !category && 'a category',
    !trimmedTitle && 'a title',
    !hasValidDate && 'a date and time',
    !recording && 'a voice recording',
    !transcript.trim() && 'transcript text',
  ].filter(Boolean)
  const canContinue = missing.length === 0 && !isRecorderBusy && !isTranscribing
  const filledFields = [category, trimmedTitle, hasValidDate, recording, transcript.trim()].filter(Boolean).length

  return (
    <main
      className="workspace-main home-main manual-report voice-report"
      aria-labelledby="voice-note-title"
    >
      <CaseHeader onBack={onBack} percent={voiceProgress(filledFields, 0)} />

      <h1 id="voice-note-title" ref={headingRef} tabIndex={-1}>
        New deviation
      </h1>
      <p className="workspace-intro">Record what happened, then choose a category and add a title.</p>

      <form
        className="login-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!canContinue || !projectId || !category || !trimmedTitle || !hasValidDate || !recording) return
          onNext({
            projectId,
            category,
            title: trimmedTitle,
            occurredAt: occurredDate.toISOString(),
            recording,
            transcript: transcript.trim(),
            additionalNote: additionalNote.trim(),
          })
        }}
      >
        <section aria-labelledby="voice-note-recording-heading">
          <h2 id="voice-note-recording-heading">Voice note</h2>
          <VoiceRecorder
            variant="circle"
            recording={recording}
            onBusyChange={setIsRecorderBusy}
            onRecordingChange={(clip) => {
              transcriptionRun.current += 1
              setRecording(clip)
              if (!transcriptEdited.current) setTranscript('')
              setTranscriptionFailed(false)
              setKeptEditedTranscript(false)
              setIsTranscribing(false)
              if (clip) void prepareTranscript(clip)
            }}
          />

          {(recording || transcript) && (
            <div className="voice-transcript-editor">
              <VoiceNoteTranscript
                value={transcript}
                onChange={(value) => {
                  transcriptEdited.current = true
                  setTranscript(value)
                }}
                status={
                  <span role="status">
                    {isTranscribing && (
                      <span className="voice-transcript-status">
                        <span className="voice-transcript-spinner" aria-hidden="true" />
                        <span>
                          {transcript && !transcriptEdited.current
                            ? 'Looking for a title…'
                            : 'Transcribing… This can take up to a minute.'}
                        </span>
                      </span>
                    )}
                  </span>
                }
              />
              {keptEditedTranscript && (
                <p role="status">Your edited transcript was kept.</p>
              )}
            </div>
          )}

          {transcriptionFailed && recording && !isRecorderBusy && (
            <>
              <p role="alert">Could not transcribe the recording. Try again or enter the text above.</p>
              <button className="text-button" type="button" onClick={() => void prepareTranscript(recording)}>
                Try again
              </button>
            </>
          )}

          <div className="login-field voice-additional-note">
            <label htmlFor="voice-additional-note">Additional note (optional)</label>
            <textarea
              id="voice-additional-note"
              value={additionalNote}
              onChange={(event) => setAdditionalNote(event.target.value)}
              maxLength={2000}
              rows={1}
            />
          </div>
        </section>

        <fieldset className="image-flow-category">
          <legend>Category</legend>
          <div className="image-flow-pills">
            {categoryOptions.map((option) => (
              <label className="image-flow-pill" key={option.value}>
                <input
                  type="radio"
                  name="voice-note-category"
                  value={option.value}
                  required
                  checked={category === option.value}
                  onChange={() => setCategory(option.value)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="login-field">
          <label htmlFor="voice-note-title-input">
            Title
            {titleSuggested && <span className="image-flow-suggested">Suggested</span>}
          </label>
          <input
            id="voice-note-title-input"
            type="text"
            value={title}
            onChange={(event) => {
              titleEdited.current = true
              setTitleSuggested(false)
              setTitle(event.target.value)
            }}
            maxLength={200}
            required
          />
        </div>

        <ProjectPicker id="voice-note-project" value={projectId} onChange={setProjectId} />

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

        <button
          className="primary-button"
          type="submit"
          disabled={!canContinue}
          aria-describedby={!canContinue ? 'voice-note-next-hint' : undefined}
        >
          Next
        </button>

        {!canContinue && (
          <p id="voice-note-next-hint" className="manual-review-hint">
            {isRecorderBusy
              ? 'Finish recording to continue.'
              : isTranscribing
                ? 'Wait for the transcription to finish.'
                : "Add " + missing.join(', ').replace(/, ([^,]*)$/, ' and $1') + " to continue."}
          </p>
        )}
      </form>
    </main>
  )
}