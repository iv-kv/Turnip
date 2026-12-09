import { useEffect, useRef, useState } from 'react'
import { transcribeVoiceNote } from '../api'
import { useToast } from '../toast/toastContext'
import VoiceNoteTranscript from '../VoiceNoteTranscript'
import CaseHeader from './CaseHeader'
import { voiceProgress } from './progress'
import { sourceOptions } from './sources'
import type { VoiceNoteDraft } from './VoiceNoteStep'
import '../ManualReport.css'
import './VoiceReport.css'

/** What "Voice note 2" hands over to the next step of the voice report flow. */
export type VoiceTranscriptResult = {
  transcript: string
  additionalNote: string
}

type VoiceTranscriptStepProps = {
  draft: VoiceNoteDraft
  /** Earlier text for this same recording. When it has a transcript, nothing is sent again. */
  saved?: VoiceTranscriptResult | null
  /** Gets the current text, so it can be shown again if the user comes back. */
  onBack: (current: VoiceTranscriptResult) => void
  onNext: (result: VoiceTranscriptResult) => void
}

type Status = 'idle' | 'transcribing' | 'error' | 'kept-own-text'

const maxLength = 2000

// Same file endings the phone flow in ManualReport.tsx uses for the upload.
const audioExtensions: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'mp4',
  'audio/ogg': 'ogg',
}

/** Voice note 2: the transcript of the recording, which the user can edit, plus an optional note. */
export default function VoiceTranscriptStep({
  draft,
  saved,
  onBack,
  onNext,
}: VoiceTranscriptStepProps) {
  const [transcript, setTranscript] = useState(saved?.transcript ?? '')
  const [additionalNote, setAdditionalNote] = useState(saved?.additionalNote ?? '')
  const [status, setStatus] = useState<Status>(
    saved?.transcript.trim() ? 'idle' : 'transcribing',
  )
  // The latest text, read when the transcription comes back.
  const latestTranscript = useRef(transcript)
  const headingRef = useRef<HTMLHeadingElement>(null)
  // True while a toast for the current request has been shown, so React's dev-mode
  // double effect run does not show the "Transcribing" toast twice.
  const announced = useRef(false)
  const toast = useToast()

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  // Sends the recording each time the status becomes 'transcribing' (on open, and on "Try again").
  useEffect(() => {
    if (status !== 'transcribing') return

    let ignore = false
    if (!announced.current) {
      announced.current = true
      toast.show('Transcribing your voice note. This can take up to a minute.', 'info')
    }
    const { recording } = draft
    const audioType = recording.type.split(';')[0].trim().toLowerCase()
    const extension = audioExtensions[audioType]

    const request = extension
      ? transcribeVoiceNote(recording, `voice-note.${extension}`)
      : Promise.reject(new Error('Unsupported audio format'))

    request
      .then(({ text }) => {
        if (ignore) return
        const result = text.trim().slice(0, maxLength)
        if (!result) throw new Error('Empty transcription')

        announced.current = false
        // Never overwrite text the user typed while waiting.
        if (latestTranscript.current.trim()) {
          setStatus('kept-own-text')
          toast.show('Transcription finished. Your own text was kept.', 'info')
        } else {
          updateTranscript(result)
          setStatus('idle')
          toast.show('Transcript ready. Check it and fix anything that is wrong.', 'success')
        }
      })
      .catch(() => {
        if (ignore) return
        announced.current = false
        setStatus('error')
        toast.show('Could not transcribe the recording. Try again or type the text yourself.', 'error')
      })

    return () => {
      ignore = true
    }
  }, [status, draft, toast])

  function updateTranscript(value: string) {
    latestTranscript.current = value
    setTranscript(value)
  }

  const trimmedTranscript = transcript.trim()
  const isTranscribing = status === 'transcribing'
  const canContinue = Boolean(trimmedTranscript) && !isTranscribing
  const sourceLabel =
    sourceOptions.find((option) => option.value === draft.source)?.label ?? draft.source
  const current = () => ({
    transcript: trimmedTranscript,
    additionalNote: additionalNote.trim(),
  })

  return (
    <main
      className="workspace-main home-main manual-report voice-report"
      aria-labelledby="voice-transcript-title"
    >
      {/* Voice note 1 is complete here (4 fields and 1 step); the transcript is the 5th field. */}
      <CaseHeader
        onBack={() => onBack({ transcript, additionalNote })}
        percent={voiceProgress(trimmedTranscript ? 5 : 4, 1)}
      />

      <h1 id="voice-transcript-title" ref={headingRef} tabIndex={-1}>
        Review transcript
      </h1>
      <p className="workspace-intro">Check what Turnip wrote down, and fix anything that is wrong.</p>

      <dl className="manual-report-summary">
        <dt>Title</dt>
        <dd>{draft.title}</dd>
        <dt>Source</dt>
        <dd>{sourceLabel}</dd>
        <dt>Date and time</dt>
        <dd>
          <time dateTime={draft.occurredAt}>
            {new Date(draft.occurredAt).toLocaleString('nb-NO', {
              dateStyle: 'short',
              timeStyle: 'short',
            })}
          </time>
        </dd>
      </dl>

      <form
        className="login-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (canContinue) onNext(current())
        }}
      >
        <div className="voice-transcript-field">
          <VoiceNoteTranscript value={transcript} onChange={updateTranscript} />

          <div role="status" aria-live="polite">
            {isTranscribing && (
              <div className="voice-transcribing">
                <span className="voice-transcribing-spinner" aria-hidden="true" />
                <div>
                  <p className="voice-transcribing-title">Transcribing your voice note…</p>
                  <p className="voice-transcribing-hint">
                    This can take up to a minute. You can already write the additional note.
                  </p>
                </div>
              </div>
            )}
            {status === 'kept-own-text' && (
              <p>Transcription finished, but your own text was kept.</p>
            )}
          </div>

          <div role="alert" aria-live="assertive">
            {status === 'error' && (
              <>
                <p>
                  Could not transcribe the recording. Try again or type the text yourself.
                </p>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => setStatus('transcribing')}
                >
                  Try again
                </button>
              </>
            )}
          </div>
        </div>

        <div className="login-field">
          <label htmlFor="voice-transcript-note">Additional note (optional)</label>
          <textarea
            id="voice-transcript-note"
            value={additionalNote}
            onChange={(event) => setAdditionalNote(event.target.value)}
            maxLength={maxLength}
            rows={3}
          />
        </div>

        <button
          className="primary-button"
          type="submit"
          disabled={!canContinue}
          aria-describedby={!canContinue ? 'voice-transcript-hint' : undefined}
        >
          {isTranscribing ? (
            <span className="voice-button-busy">
              <span className="voice-transcribing-spinner is-small" aria-hidden="true" />
              Transcribing…
            </span>
          ) : (
            'Next'
          )}
        </button>

        {!canContinue && (
          <p id="voice-transcript-hint" className="manual-review-hint">
            {isTranscribing
              ? 'Wait for the transcription to finish.'
              : 'Add the transcript text to continue.'}
          </p>
        )}
      </form>
    </main>
  )
}
